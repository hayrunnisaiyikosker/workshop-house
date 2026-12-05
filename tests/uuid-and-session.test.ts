import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const PASSWORD = 'Password123!';
const UNKNOWN_UUID = '00000000-0000-4000-8000-000000000000';

function sidOf(setCookie: string[] | string | undefined): string | undefined {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return list.find((c) => c.startsWith('connect.sid='))?.split(';')[0];
}

async function login(email: string) {
  const res = await request(app).post('/auth/login').send({ email, password: PASSWORD });
  return sidOf(res.headers['set-cookie']);
}

describe('Session rotation, invalid UUIDs and generic JSON errors', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('issues a new connect.sid on every login and the new cookie is authenticated', async () => {
    const first = await login('charlie.learner@workshophouse.test');
    expect(first).toBeTruthy();

    const second = await request(app)
      .post('/auth/login')
      .set('Cookie', first!)
      .send({ email: 'charlie.learner@workshophouse.test', password: PASSWORD });
    const newSid = sidOf(second.headers['set-cookie']);
    expect(newSid).toBeTruthy();
    expect(newSid).not.toBe(first);

    const page = await request(app).get('/my-sessions').set('Cookie', newSid!);
    expect(page.status).toBe(200);
  });

  it('GET /sessions/not-a-uuid returns 404, not 500', async () => {
    const res = await request(app).get('/sessions/not-a-uuid');
    expect(res.status).toBe(404);
  });

  it('GET /sessions/<unknown uuid> returns 404', async () => {
    const res = await request(app).get(`/sessions/${UNKNOWN_UUID}`);
    expect(res.status).toBe(404);
  });

  it('trainer route with a bad id returns 404', async () => {
    const sid = await login('alice.trainer@workshophouse.test');
    const res = await request(app)
      .get('/trainer/sessions/not-a-uuid/attendance')
      .set('Cookie', sid!);
    expect(res.status).toBe(404);
  });

  it('coordinator route with a bad id returns 404', async () => {
    const sid = await login('coordinator@workshophouse.test');
    const res = await request(app)
      .get('/coordinator/courses/not-a-uuid/edit')
      .set('Cookie', sid!);
    expect(res.status).toBe(404);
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