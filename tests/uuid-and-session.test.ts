import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { extractCsrf, loginAgent } from './helpers/csrf.js';

const PASSWORD = 'Password123!';
const UNKNOWN_UUID = '00000000-0000-4000-8000-000000000000';

function sidOf(setCookie: string[] | string | undefined): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return list.find((c) => c.startsWith('connect.sid='))?.split(';')[0];
}

describe('Session rotation, invalid UUIDs and generic JSON errors', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('issues a new connect.sid on login and the new cookie is authenticated', async () => {
    const loginPage = await request(app).get('/auth/login');
    const before = sidOf(loginPage.headers['set-cookie']);
    expect(before).toBeTruthy();

    const res = await request(app)
      .post('/auth/login')
      .set('Cookie', before!)
      .type('form')
      .send({
        _csrf: extractCsrf(loginPage.text),
        email: 'charlie.learner@workshophouse.test',
        password: PASSWORD,
      });
    expect(res.status).toBe(302);

    const after = sidOf(res.headers['set-cookie']);
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);

    const page = await request(app).get('/my-sessions').set('Cookie', after!);
    expect(page.status).toBe(200);
  });

  it('GET /sessions/not-a-uuid returns 404, not 500', async () => {
    expect((await request(app).get('/sessions/not-a-uuid')).status).toBe(404);
  });

  it('GET /sessions/<unknown uuid> returns 404', async () => {
    expect((await request(app).get(`/sessions/${UNKNOWN_UUID}`)).status).toBe(404);
  });

  it('trainer route with a bad id returns 404', async () => {
    const agent = await loginAgent(app, 'alice.trainer@workshophouse.test');
    expect((await agent.get('/trainer/sessions/not-a-uuid/attendance')).status).toBe(404);
  });

  it('coordinator route with a bad id returns 404', async () => {
    const agent = await loginAgent(app, 'coordinator@workshophouse.test');
    expect((await agent.get('/coordinator/courses/not-a-uuid/edit')).status).toBe(404);
  });

  it('JSON error responses use a generic message', async () => {
    const mini = express();
    mini.get('/boom', () => {
      throw new Error('secret SQL detail: relation "x" does not exist');
    });
    mini.use(errorHandler);

    const res = await request(mini).get('/boom').set('Accept', 'application/json');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal Server Error');
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});