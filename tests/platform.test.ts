import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { seedCatalog } from '../src/db/seed-catalog.js';
import { buildCalendar } from '../src/lib/calendar.js';

type Agent = ReturnType<typeof request.agent>;
const token = async (a: Agent, url: string) => (await a.get(url)).text.match(/name="_csrf" value="([^"]+)"/)![1]!;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function signIn(email: string, password = 'Password123!') {
  const a = request.agent(app);
  const _csrf = await token(a, '/auth/login');
  const res = await a.post('/auth/login').type('form').send({ _csrf, email, password });
  return { a, ok: res.status === 302 };
}

describe('Platform features', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('verifies only the learner’s own booking and never checks them in', async () => {
    const row = (await query<{ code: string; id: string }>(
      `SELECT e.checkin_code AS code, e.id FROM enrollments e JOIN users u ON u.id = e.learner_id
       JOIN sessions s ON s.id = e.session_id
       WHERE u.email = 'charlie.learner@workshophouse.test' AND e.status = 'active' AND s.starts_at > NOW() LIMIT 1`
    )).rows[0]!;
    const check = async (email: string) => {
      const { a } = await signIn(email);
      const _csrf = await token(a, '/verify');
      return (await a.post('/verify').type('form').send({ _csrf, code: row.code })).text;
    };
    expect(await check('charlie.learner@workshophouse.test')).toContain('Confirmed booking');
    expect(await check('diana.learner@workshophouse.test')).toContain('Booking not found');
    expect((await query('SELECT 1 FROM attendance WHERE enrollment_id = $1', [row.id])).rows).toHaveLength(0);
  });

  it('invites a trainer whose link works once', async () => {
    const { a } = await signIn('coordinator@workshophouse.test');
    const _csrf = await token(a, '/coordinator/trainers');
    await a.post('/coordinator/trainers').field('_csrf', _csrf).field('name', 'New Trainer')
      .field('email', 'new.trainer@example.test').attach('photo', PNG, 'me.png');
    const path = (await a.get('/coordinator/trainers')).text.match(/\/auth\/set-password\/[0-9a-f]{64}/)![0];
    const guest = request.agent(app);
    const t = await token(guest, path);
    await guest.post(path).type('form').send({ _csrf: t, password: 'FreshPass123', confirm_password: 'FreshPass123' });
    expect((await request(app).get(path)).status).toBe(410);
    expect((await signIn('new.trainer@example.test', 'FreshPass123')).ok).toBe(true);
  });

  it('keeps learner photos private and rejects non-images', async () => {
    const { a } = await signIn('charlie.learner@workshophouse.test');
    const _csrf = await token(a, '/profile');
    const id = (await query<{ id: string }>("SELECT id FROM users WHERE email = 'charlie.learner@workshophouse.test'")).rows[0]!.id;
    await a.post('/profile/photo').field('_csrf', _csrf).attach('photo', Buffer.from('<svg onload=alert(1)>'), 'x.png');
    expect((await a.get(`/users/${id}/photo`)).status).toBe(404);
    await a.post('/profile/photo').field('_csrf', _csrf).attach('photo', PNG, 'me.png');
    expect((await a.get(`/users/${id}/photo`)).status).toBe(200);
    expect((await request(app).get(`/users/${id}/photo`)).status).toBe(404);
  });

  it('lets a coordinator use a learner profile without extra setup', async () => {
    const { a } = await signIn('coordinator@workshophouse.test');
    const _csrf = await token(a, '/profile');
    expect((await a.post('/profile/switch').type('form').send({ _csrf, role: 'learner' })).status).toBe(302);
    expect((await a.get('/notifications')).status).toBe(200);
    expect((await a.get('/coordinator/trainers')).status).toBe(403);
  });

  it('marks notifications as read', async () => {
    const { a } = await signIn('charlie.learner@workshophouse.test');
    const _csrf = await token(a, '/notifications');
    await a.post('/notifications/read').type('form').send({ _csrf });
    const unread = await query(
      `SELECT 1 FROM notifications n JOIN users u ON u.id = n.user_id
       WHERE u.email = 'charlie.learner@workshophouse.test' AND read_at IS NULL`
    );
    expect(unread.rows).toHaveLength(0);
  });

  it('adds catalogue workshops once and keeps existing bookings', async () => {
    const before = (await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM enrollments')).rows[0]!.n;
    expect(await seedCatalog()).toBe(9);
    expect(await seedCatalog()).toBe(0);
    const after = (await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM enrollments')).rows[0]!.n;
    expect(after).toBe(before + 1);
    expect((await request(app).get('/home')).text).toContain('What’s on');
    expect((await request(app).get('/sessions?q=pottery')).text).toContain('Wheel-Thrown Pottery Basics');
  });

  it('builds a Monday-first month and moves across years', () => {
    const cal = buildCalendar([], '2027-01', undefined);
    expect([cal.prev, cal.next]).toEqual(['2026-12', '2027-02']);
    expect(cal.weeks[0]!.findIndex((c) => c?.n === 1)).toBe(4);
  });
});
