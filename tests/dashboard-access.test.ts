import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

async function loginAgent(email: string) {
  const agent = request.agent(app);
  await agent.post('/auth/login').send({ email, password: 'Password123!' });
  return agent;
}

describe('Dashboard access by role', () => {
  beforeAll(async () => {
    await seed();
  });
  afterAll(async () => {
    await pool.end();
  });

  it('learner gets 403', async () => {
    const agent = await loginAgent('charlie.learner@workshophouse.test');
    expect((await agent.get('/dashboard')).status).toBe(403);
  });

  it('trainer and coordinator get 200', async () => {
    const t = await loginAgent('alice.trainer@workshophouse.test');
    expect((await t.get('/dashboard')).status).toBe(200);
    const c = await loginAgent('coordinator@workshophouse.test');
    expect((await c.get('/dashboard')).status).toBe(200);
  });

  it('learner pages do not link to the dashboard', async () => {
    const agent = await loginAgent('charlie.learner@workshophouse.test');
    const res = await agent.get('/');
    expect(res.text).not.toContain('href="/dashboard"');
  });
});