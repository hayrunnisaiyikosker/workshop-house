import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

type Agent = ReturnType<typeof request.agent>;
const COORDINATOR = 'coordinator@workshophouse.test';
const LEARNER = 'charlie.learner@workshophouse.test';

const token = async (a: Agent, url = '/profile') =>
  (await a.get(url)).text.match(/name="_csrf" value="([^"]+)"/)![1]!;

// supertest requests must not overlap, so the token is fetched first
async function post(a: Agent, url: string, body: Record<string, string> = {}) {
  const _csrf = await token(a);
  return a.post(url).type('form').send({ _csrf, ...body });
}

async function signIn(email: string, password = 'Password123!') {
  const a = request.agent(app);
  const _csrf = await token(a, '/auth/login');
  const res = await a.post('/auth/login').type('form').send({ _csrf, email, password });
  return { a, res };
}

const userId = async (email: string) =>
  (await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email])).rows[0]!.id;
const rolesOf = async (id: string) =>
  (await query<{ role: string }>('SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role', [id])).rows.map((r) => r.role);

describe('One identity, several roles', () => {
  let clara: string;
  let users: number;
  const count = async () => (await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users')).rows[0]!.n;

  beforeAll(async () => {
    await seed();
    clara = await userId(COORDINATOR);
    // Start from a coordinator without a learner profile
    await query("DELETE FROM user_roles WHERE user_id = $1 AND role = 'learner'", [clara]);
    users = await count();
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('activates a learner profile on the same identity', async () => {
    const { a } = await signIn(COORDINATOR);
    expect((await a.get('/profile')).text).toContain('Activate learner profile');
    expect((await post(a, '/profile/activate-learner')).status).toBe(302);
    expect(await rolesOf(clara)).toEqual(['coordinator', 'learner']);
    expect(await count()).toBe(users);
  });

  it('switches both ways without signing in again, keeping bookings on the identity', async () => {
    const { a } = await signIn(COORDINATOR);
    expect((await post(a, '/profile/switch', { role: 'learner' })).headers['location']).toBe('/my-sessions');
    expect((await a.get('/coordinator/users')).status).toBe(403);

    const session = (await query<{ id: string }>("SELECT id FROM sessions WHERE room = 'Studio B'")).rows[0]!.id;
    await post(a, `/sessions/${session}/enroll`);
    const booked = await query('SELECT 1 FROM enrollments WHERE session_id = $1 AND learner_id = $2', [session, clara]);
    expect(booked.rows).toHaveLength(1);

    expect((await post(a, '/profile/switch', { role: 'coordinator' })).headers['location']).toBe('/dashboard');
    expect((await a.get('/coordinator/users')).status).toBe(200);
    await post(a, '/profile/switch', { role: 'learner' });
    expect((await a.get('/my-sessions')).text).toContain(`/sessions/${session}`);
  });

  it('refuses escalation and ignores any user id sent by the browser', async () => {
    const charlie = await userId(LEARNER);
    const { a } = await signIn(LEARNER);
    expect((await post(a, '/profile/switch', { role: 'coordinator', userId: clara })).status).toBe(403);
    expect((await post(a, '/profile/activate-learner', { userId: clara })).status).toBe(403);
    expect((await post(a, `/coordinator/users/${charlie}/roles`, { roles: 'coordinator' })).status).toBe(403);
    expect(await rolesOf(charlie)).toEqual(['learner']);
    expect((await a.get('/profile')).text).not.toContain(COORDINATOR);
  });

  it('rejects a switch without a valid CSRF token', async () => {
    const { a } = await signIn(COORDINATOR);
    const res = await a.post('/profile/switch').type('form').send({ role: 'learner', _csrf: 'wrong' });
    expect(res.status).toBe(403);
    expect((await a.get('/coordinator/users')).status).toBe(200);
  });

  it('keeps protected routes closed to visitors and registration learner-only', async () => {
    expect((await request(app).get('/coordinator/users')).status).not.toBe(200);
    const a = request.agent(app);
    const _csrf = await token(a, '/auth/register');
    await a.post('/auth/register').type('form').send({
      _csrf, name: 'New Person', email: 'identity@example.test', role: 'coordinator',
      password: 'Maple-river-42', confirm_password: 'Maple-river-42',
    });
    expect(await rolesOf(await userId('identity@example.test'))).toEqual(['learner']);
    expect((await signIn('identity@example.test', 'Maple-river-42')).res.status).toBe(302);
  });
});
