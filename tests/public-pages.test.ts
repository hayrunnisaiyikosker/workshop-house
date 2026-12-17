import { loginAgent } from './helpers/csrf.js';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

describe('Public Pages (/about and /community)', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /about returns 200 for unauthenticated visitors and marks aria-current="page"', async () => {
    const res = await request(app).get('/about');
    expect(res.status).toBe(200);
    expect(res.text).toContain('About Workshop House');
    expect(res.text).toContain('href="/community"');
    expect(res.text).toContain('href="/about" aria-current="page"');
  });

  it('GET /community returns 200 for unauthenticated visitors, lists seeded trainers, and respects show_email', async () => {
    const res = await request(app).get('/community');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Community');
    expect(res.text).toContain('href="/community" aria-current="page"');
    expect(res.text).toContain('href="/about"');

    const trainers = await query<{ name: string; email: string; show_email: boolean }>(
      `SELECT name, email, show_email
       FROM users
       WHERE role = 'trainer'`
    );
    expect(trainers.rows.length).toBeGreaterThan(0);

    for (const trainer of trainers.rows) {
      expect(res.text).toContain(trainer.name);
      if (trainer.show_email) {
        expect(res.text).toContain(trainer.email);
      } else {
        expect(res.text).not.toContain(trainer.email);
      }
    }

    // Non-trainer emails must never appear on the public community page
    const nonTrainers = await query<{ email: string }>(
      `SELECT email FROM users WHERE role <> 'trainer'`
    );
    for (const user of nonTrainers.rows) {
      expect(res.text).not.toContain(user.email);
    }
  });

  it('GET /about and GET /community return 200 for authenticated learner, trainer, and coordinator', async () => {
    const accounts = [
      'charlie.learner@workshophouse.test',
      'alice.trainer@workshophouse.test',
      'coordinator@workshophouse.test',
    ];

    for (const email of accounts) {
      const agent = await loginAgent(app, email);
      const aboutRes = await agent.get('/about');
      
      expect(aboutRes.status).toBe(200);
      expect(aboutRes.text).toContain('href="/about" aria-current="page"');

      const communityRes = await agent.get('/community');
      expect(communityRes.status).toBe(200);
      expect(communityRes.text).toContain('href="/community" aria-current="page"');
    }
  });
});
