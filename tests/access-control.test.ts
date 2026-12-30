import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { query } from '../src/db/pool.js';
import { loginAgent } from './helpers/csrf.js';

describe('people only reach their own data', () => {
  it('hides one learner’s booking from another', async () => {
    const { rows } = await query<{ id: string }>(
      `SELECT e.id FROM enrollments e JOIN users u ON u.id = e.learner_id
       WHERE u.email = 'charlie.learner@workshophouse.test' LIMIT 1`
    );
    const other = await loginAgent(app, 'george.learner@workshophouse.test');
    expect((await other.get(`/bookings/${rows[0]!.id}`)).status).toBe(404);
  });

  it('keeps learners and guests out of the user list', async () => {
    const learner = await loginAgent(app, 'george.learner@workshophouse.test');
    expect((await learner.get('/coordinator/users')).status).toBe(403);
    expect((await request(app).get('/coordinator/users')).status).toBe(302);
  });

  it('keeps a trainer out of another trainer’s attendance list', async () => {
    const { rows } = await query<{ id: string }>(
      `SELECT s.id FROM sessions s JOIN users u ON u.id = s.trainer_id
       WHERE u.email = 'alice.trainer@workshophouse.test' LIMIT 1`
    );
    const bob = await loginAgent(app, 'bob.trainer@workshophouse.test');
    expect((await bob.get(`/trainer/sessions/${rows[0]!.id}/attendance`)).status).toBe(403);
  });

  it('only allows our own scripts to run', async () => {
    const res = await request(app).get('/auth/login');
    expect(res.headers['content-security-policy']).toContain("script-src 'self' 'nonce-");
    expect(res.text).not.toMatch(/\son(click|change|submit|load)=/);
  });
});
