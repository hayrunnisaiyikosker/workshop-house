import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

describe('CSRF Protection', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  // ── Missing token → 403 ──────────────────────────────────────────

  it('POST /auth/login without CSRF token returns 403', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'coordinator@workshophouse.test', password: 'Password123!' });
    expect(res.status).toBe(403);
  });

  it('POST /preferences without CSRF token returns 403', async () => {
    const agent = request.agent(app);
    await agent
      .post('/auth/login')
      .send({ _csrf: 'dummy', email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const res = await agent.post('/preferences').send({ text_scale: '150' });
    expect(res.status).toBe(403);
  });

  // ── Invalid token → 403 ──────────────────────────────────────────

  it('POST /auth/login with invalid CSRF token returns 403', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ _csrf: 'invalidtoken', email: 'coordinator@workshophouse.test', password: 'Password123!' });
    expect(res.status).toBe(403);
  });

  it('POST /preferences with invalid CSRF token returns 403', async () => {
    const agent = request.agent(app);
    await agent
      .post('/auth/login')
      .send({ _csrf: 'dummy', email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const res = await agent.post('/preferences').send({ _csrf: 'invalidtoken', text_scale: '150' });
    expect(res.status).toBe(403);
  });

  // ── GET requests unaffected ──────────────────────────────────────

  it('GET /auth/login is unaffected by CSRF middleware', async () => {
    const res = await request(app).get('/auth/login');
    expect(res.status).toBe(200);
  });

  it('GET /sessions is unaffected by CSRF middleware', async () => {
    const res = await request(app).get('/sessions');
    expect(res.status).toBe(200);
  });

  // ── Login with valid CSRF token ──────────────────────────────────

  it('Login with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // GET the login page to obtain a CSRF token from the rendered form (same agent/session)
    const getRes = await agent.get('/auth/login');
    expect(getRes.status).toBe(200);

    // Extract the CSRF token from the form HTML
    const csrfMatch = getRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    // Now POST with the valid token using the same agent/session
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'coordinator@workshophouse.test', password: 'Password123!' });
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/home');
  });

  // ── Logout with valid CSRF token ─────────────────────────────────

  it('Logout with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // Login first
    const getRes = await agent.get('/auth/login');
    const csrfMatch = getRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'coordinator@workshophouse.test', password: 'Password123!' });

    // GET the page that renders the logout form (any authenticated page)
    const pageRes = await agent.get('/coordinator/sessions');
    expect(pageRes.status).toBe(200);

    // Extract CSRF token from the logout form
    const logoutCsrfMatch = pageRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(logoutCsrfMatch).toBeTruthy();
    const logoutCsrfToken = logoutCsrfMatch![1];

    // POST logout with valid token
    const logoutRes = await agent
      .post('/auth/logout')
      .send({ _csrf: logoutCsrfToken });
    expect(logoutRes.status).toBe(302);
    expect(logoutRes.header.location).toBe('/auth/login');
  });

  // ── Enrollment with valid CSRF token ─────────────────────────────

  it('Enrollment with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // Login as learner
    const loginRes = await agent.get('/auth/login');
    const csrfMatch = loginRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'evan.learner@workshophouse.test', password: 'Password123!' });

    // GET session detail page to obtain CSRF token for enroll form
    const sessionsRes = await agent.get('/sessions');
    expect(sessionsRes.status).toBe(200);

    const enrollCsrfMatch = sessionsRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(enrollCsrfMatch).toBeTruthy();
    const enrollCsrfToken = enrollCsrfMatch![1];

    // Find a session ID from the rendered page
    const sessionIdMatch = sessionsRes.text.match(/\/sessions\/([0-9a-f-]+)\"/);
    if (sessionIdMatch) {
      const sessionId = sessionIdMatch[1];
      const enrollRes = await agent
        .post(`/sessions/${sessionId}/enroll`)
        .send({ _csrf: enrollCsrfToken });
      expect(enrollRes.status).toBe(302);
    }
  });

  // ── Cancellation with valid CSRF token ───────────────────────────

  it('Cancellation with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // Login as learner who has an active enrollment
    const loginRes = await agent.get('/auth/login');
    const csrfMatch = loginRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    // GET my-sessions to find an enrollment to cancel and obtain CSRF token
    const mySessionsRes = await agent.get('/my-sessions');
    expect(mySessionsRes.status).toBe(200);

    const cancelCsrfMatch = mySessionsRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(cancelCsrfMatch).toBeTruthy();
    const cancelCsrfToken = cancelCsrfMatch![1];

    // Find a cancellable enrollment
    const cancelMatch = mySessionsRes.text.match(/action="\/sessions\/([0-9a-f-]+)\/cancel"/);
    if (cancelMatch) {
      const sessionId = cancelMatch[1];
      const cancelRes = await agent
        .post(`/sessions/${sessionId}/cancel`)
        .send({ _csrf: cancelCsrfToken, confirm: 'yes' });
      expect(cancelRes.status).toBe(302);
    }
  });

  // ── Preferences with valid CSRF token ────────────────────────────

  it('Preferences with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // Login as learner
    const loginRes = await agent.get('/auth/login');
    const csrfMatch = loginRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    // GET preferences page to obtain CSRF token
    const prefsRes = await agent.get('/preferences');
    expect(prefsRes.status).toBe(200);

    const prefsCsrfMatch = prefsRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(prefsCsrfMatch).toBeTruthy();
    const prefsCsrfToken = prefsCsrfMatch![1];

    // POST preferences with valid CSRF token
    const updateRes = await agent
      .post('/preferences')
      .send({ _csrf: prefsCsrfToken, text_scale: '125' });
    expect(updateRes.status).toBe(302);
    expect(updateRes.header.location).toBe('/preferences');
  });

  // ── Attendance with valid CSRF token ─────────────────────────────

  it('Attendance with valid CSRF token succeeds', async () => {
    const agent = request.agent(app);

    // Login as trainer
    const loginRes = await agent.get('/auth/login');
    const csrfMatch = loginRes.text.match(/name="_csrf" value="([^"]+)"/);
    expect(csrfMatch).toBeTruthy();
    const csrfToken = csrfMatch![1];

    await agent
      .post('/auth/login')
      .send({ _csrf: csrfToken, email: 'alice.trainer@workshophouse.test', password: 'Password123!' });

    // GET attendance page to obtain CSRF token
    const sessionRes = await agent.get('/trainer/sessions');
    expect(sessionRes.status).toBe(200);

    // Find Alice's session ID from the page
    const sessionIdMatch = sessionRes.text.match(/href="\/trainer\/sessions\/([0-9a-f-]+)\/attendance"/);
    if (sessionIdMatch) {
      const sessionId = sessionIdMatch[1];
      const attendanceRes = await agent.get(`/trainer/sessions/${sessionId}/attendance`);
      expect(attendanceRes.status).toBe(200);

      const attCsrfMatch = attendanceRes.text.match(/name="_csrf" value="([^"]+)"/);
      expect(attCsrfMatch).toBeTruthy();
      const attCsrfToken = attCsrfMatch![1];

      // Find an enrollment ID from the page
      const enrollmentMatch = attendanceRes.text.match(/action="\/trainer\/sessions\/[0-9a-f-]+\/attendance\/([0-9a-f-]+)"/);
      if (enrollmentMatch) {
        const enrollmentId = enrollmentMatch[1];
        const markRes = await agent
          .post(`/trainer/sessions/${sessionId}/attendance/${enrollmentId}`)
          .send({ _csrf: attCsrfToken, status: 'attended' });
        expect(markRes.status).toBe(302);
      }
    }
  });
});