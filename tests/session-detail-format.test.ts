import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

describe('Session Detail Format', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('detail page does not contain raw date strings or email', async () => {
    const learnerAgent = request.agent(app);
    await learnerAgent
      .post('/auth/login')
      .send({ email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const sessionRes = await query<{ id: string }>(
      "SELECT id FROM sessions WHERE room IS NOT NULL LIMIT 1"
    );
    const sessionId = sessionRes.rows[0]!.id;

    const res = await learnerAgent.get(`/sessions/${sessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('GMT+');
    expect(res.text).not.toContain('@workshophouse.test');
  });
});