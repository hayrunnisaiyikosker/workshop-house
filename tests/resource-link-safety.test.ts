import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { isSafeHttpUrl } from '../src/services/sessions.js';

describe('isSafeHttpUrl unit tests', () => {
  it('returns true for https:', () => {
    expect(isSafeHttpUrl('https://example.org/')).toBe(true);
  });

  it('returns true for http:', () => {
    expect(isSafeHttpUrl('http://example.org/')).toBe(true);
  });

  it('returns false for javascript:', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
  });

  it('returns false for data:', () => {
    expect(isSafeHttpUrl('data:text/html,<script>')).toBe(false);
  });

  it('returns false for ftp:', () => {
    expect(isSafeHttpUrl('ftp://example.org/')).toBe(false);
  });

  it('returns false for scheme-less www', () => {
    expect(isSafeHttpUrl('www.example.org')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(isSafeHttpUrl('')).toBe(false);
  });

  it('returns false for null', () => {
    expect(isSafeHttpUrl(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isSafeHttpUrl(undefined)).toBe(false);
  });
});

describe('Resource link safety (page)', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('renders "Materials link unavailable" and hides javascript: url', async () => {
    const learnerAgent = request.agent(app);
    await learnerAgent
      .post('/auth/login')
      .send({ email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    // Find a session where charlie is actively enrolled
    const sessionRes = await query<{ session_id: string }>(
      `SELECT e.session_id
       FROM enrollments e
       WHERE e.learner_id = (SELECT id FROM users WHERE email = 'charlie.learner@workshophouse.test')
         AND e.status = 'active'
       LIMIT 1`
    );
    const sessionId = sessionRes.rows[0]!.session_id;

    // Set resource_url to javascript: directly in DB
    await query('UPDATE sessions SET resource_url = $1 WHERE id = $2', [
      'javascript:alert(1)',
      sessionId,
    ]);

    // GET session detail page
    const detailRes = await learnerAgent.get(`/sessions/${sessionId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.text).toContain('Materials link unavailable');
    expect(detailRes.text).not.toContain('javascript:alert');

    // GET my-sessions page
    const mySessionsRes = await learnerAgent.get('/my-sessions');
    expect(mySessionsRes.status).toBe(200);
    expect(mySessionsRes.text).toContain('Materials link unavailable');
    expect(mySessionsRes.text).not.toContain('javascript:alert');
  });
});