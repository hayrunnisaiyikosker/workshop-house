import { describe, it, expect, afterAll } from 'vitest';
import type { Request, Response } from 'express';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { limitAuthAttempts } from '../src/middleware/limitAuth.js';
import { getPaymentProvider } from '../src/services/payment-provider.js';
import { markAttendanceManual } from '../src/services/attendance.js';

describe('Production safety', () => {
  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('blocks the eleventh sign-in attempt from one address', () => {
    let passed = 0;
    let status = 0;
    const res = { status: (c: number) => { status = c; return { type: () => ({ send: () => undefined }) }; } };
    for (let i = 0; i < 11; i++) {
      limitAuthAttempts(
        { method: 'POST', path: '/login', ip: '203.0.113.9' } as Request,
        res as unknown as Response,
        () => { passed++; }
      );
    }
    expect(passed).toBe(10);
    expect(status).toBe(429);
  });

  it('keeps the test checkout off in production unless explicitly allowed', () => {
    const before = { ...process.env };
    process.env['PAYMENT_MODE'] = 'sandbox';
    process.env['NODE_ENV'] = 'production';
    delete process.env['ALLOW_SANDBOX_IN_PRODUCTION'];
    expect(getPaymentProvider()).toBeNull();
    process.env['ALLOW_SANDBOX_IN_PRODUCTION'] = 'true';
    expect(getPaymentProvider()?.name).toBe('sandbox');
    process.env = before;
  });

  it('rejects a post without a CSRF token', async () => {
    const res = await request(app).post('/auth/login').type('form').send({ email: 'a@b.test', password: 'x' });
    expect(res.status).toBe(403);
  });

  it('will not record an unpaid learner as attended', async () => {
    await seed();
    const row = (await query<{ id: string; session_id: string; trainer_id: string }>(
      `SELECT e.id, e.session_id, s.trainer_id FROM enrollments e JOIN sessions s ON s.id = e.session_id
       WHERE e.status = 'active' AND s.starts_at > NOW() LIMIT 1`
    )).rows[0]!;
    await query(
      "UPDATE enrollments SET payment_due_at = NOW() + INTERVAL '1 hour', paid_at = NULL WHERE id = $1",
      [row.id]
    );
    const result = await markAttendanceManual(row.session_id, row.id, 'attended', row.trainer_id, 'trainer');
    expect(result).toMatchObject({ success: false, reason: 'UNPAID' });
  });

  it('shows a readable message for a course photo that is not an image', async () => {
    const agent = request.agent(app);
    const token = async (url: string) => (await agent.get(url)).text.match(/name="_csrf" value="([^"]+)"/)![1]!;
    // supertest requests must not overlap, so each token is fetched first
    const loginToken = await token('/auth/login');
    await agent.post('/auth/login').type('form').send({
      _csrf: loginToken, email: 'coordinator@workshophouse.test', password: 'Password123!',
    });
    const _csrf = await token('/coordinator/courses/new');
    const res = await agent.post('/coordinator/courses/new')
      .field('_csrf', _csrf).field('title', 'Photo check').field('description', 'A long enough description.')
      .attach('image', Buffer.from('not an image'), 'x.png');
    expect(res.status).toBe(422);
    expect(res.text).toContain('Course photo must be a valid JPG, PNG, or WebP image.');
  });
});
