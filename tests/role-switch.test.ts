import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { setRoles } from '../src/services/roles.js';

type Agent = ReturnType<typeof request.agent>;
const csrf = async (a: Agent) => (await a.get('/profile')).text.match(/name="_csrf" value="([^"]+)"/)![1]!;
// Fetch the token before building the POST: supertest requests must not overlap
const switchTo = async (a: Agent, role: string) => {
  const _csrf = await csrf(a);
  return a.post('/profile/switch').type('form').send({ _csrf, role });
};

async function signIn(email: string): Promise<Agent> {
  const a = request.agent(app);
  const token = (await a.get('/auth/login')).text.match(/name="_csrf" value="([^"]+)"/)![1];
  await a.post('/auth/login').type('form').send({ _csrf: token, email, password: 'Password123!' });
  return a;
}

describe('Profile switching', () => {
  let clara: string;

  beforeAll(async () => {
    await seed();
    clara = (await query<{ id: string }>("SELECT id FROM users WHERE email = 'coordinator@workshophouse.test'")).rows[0]!.id;
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('rejects a role the account does not hold', async () => {
    const a = await signIn('charlie.learner@workshophouse.test');
    expect((await switchTo(a, 'coordinator')).status).toBe(403);
    expect((await a.get('/coordinator/users')).status).toBe(403);
  });

  it('switches between held roles without signing in again', async () => {
    expect(await setRoles(clara, clara, ['learner', 'trainer', 'coordinator'])).toBeNull();
    const a = await signIn('coordinator@workshophouse.test');
    for (const [role, coordinatorPage] of [['learner', 403], ['trainer', 403], ['coordinator', 200]] as const) {
      expect((await switchTo(a, role)).status).toBe(302);
      expect((await a.get('/coordinator/users')).status).toBe(coordinatorPage);
    }
  });

  it('drops a revoked role on the next request', async () => {
    const a = await signIn('coordinator@workshophouse.test');
    await switchTo(a, 'trainer');
    await setRoles(clara, clara, ['coordinator']);
    expect((await a.get('/coordinator/users')).status).toBe(200);
    expect((await switchTo(a, 'trainer')).status).toBe(403);
  });

  it('will not let a coordinator lock themselves out', async () => {
    expect(await setRoles(clara, clara, ['learner'])).not.toBeNull();
  });
});
