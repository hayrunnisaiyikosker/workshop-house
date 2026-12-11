import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

async function getCsrfToken(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

describe('Authentication & Role-Based Access Control', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('renders login page with proper accessibility landmarks and form fields', async () => {
    const res = await request(app).get('/auth/login');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Sign In');
    expect(res.text).toContain('id="email"');
    expect(res.text).toContain('id="password"');
    expect(res.text).toContain('Skip to main content');
  });

  it('fails with 422 when submitting invalid email format', async () => {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/auth/login');
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: token, email: 'not-an-email', password: 'Password123!' });

    expect(res.status).toBe(422);
    expect(res.text).toContain('Please enter a valid email address');
    expect(res.text).toContain('role="alert"');
  });

  it('fails with 422 when password is empty', async () => {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/auth/login');
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: token, email: 'coordinator@workshophouse.test', password: '' });

    expect(res.status).toBe(422);
    expect(res.text).toContain('Password is required');
  });

  it('fails with 422 on incorrect password', async () => {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/auth/login');
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: token, email: 'coordinator@workshophouse.test', password: 'WrongPassword999!' });

    expect(res.status).toBe(422);
    expect(res.text).toContain('Invalid email or password');
  });

  it('fails with 422 on non-existent email', async () => {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/auth/login');
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: token, email: 'nonexistent@workshophouse.test', password: 'Password123!' });

    expect(res.status).toBe(422);
    expect(res.text).toContain('Invalid email or password');
  });

  it('logs in successfully and sets session cookie', async () => {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/auth/login');
    const res = await agent
      .post('/auth/login')
      .send({ _csrf: token, email: 'coordinator@workshophouse.test', password: 'Password123!' });

    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/home');
    expect(res.header['set-cookie']).toBeDefined();
    const cookie = res.header['set-cookie']![0];
    expect(cookie).toContain('connect.sid');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });

  it('allows guest access to GET / and renders the homepage heading', async () => {
    const res = await request(app).get('/home');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Learn a craft by doing, together.');
  });

  it('redirects unauthenticated users trying to access /my-sessions', async () => {
    const res = await request(app).get('/my-sessions');
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/auth/login');
  });

  it('redirects unauthenticated users trying to access role-protected pages', async () => {
    const res = await request(app).get('/coordinator/sessions');
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/auth/login');
  });

  it('denies learner from accessing coordinator area with 403 Forbidden', async () => {
    const agent = request.agent(app);

    // Login as learner
    const loginToken = await getCsrfToken(agent, '/auth/login');
    const loginRes = await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });
    expect(loginRes.status).toBe(302);

    // Try accessing coordinator route
    const coordRes = await agent.get('/coordinator/sessions');
    expect(coordRes.status).toBe(403);
    expect(coordRes.text).toContain('Access Forbidden');
    expect(coordRes.text).toContain('does not have permission');
  });

  it('allows coordinator to access coordinator area', async () => {
    const agent = request.agent(app);

    // Login as coordinator
    const loginToken = await getCsrfToken(agent, '/auth/login');
    const loginRes = await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'coordinator@workshophouse.test', password: 'Password123!' });
    expect(loginRes.status).toBe(302);

    const coordRes = await agent.get('/coordinator/sessions');
    expect(coordRes.status).toBe(200);
    expect(coordRes.text).toContain('Manage Sessions');
  });

  it('allows trainer to access trainer area and denies learner', async () => {
    const trainerAgent = request.agent(app);
    const trainerToken = await getCsrfToken(trainerAgent, '/auth/login');
    await trainerAgent
      .post('/auth/login')
      .send({ _csrf: trainerToken, email: 'alice.trainer@workshophouse.test', password: 'Password123!' });

    const trainerRes = await trainerAgent.get('/trainer/sessions');
    expect(trainerRes.status).toBe(200);
    expect(trainerRes.text).toContain('Trainer Dashboard');

    const learnerAgent = request.agent(app);
    const learnerToken = await getCsrfToken(learnerAgent, '/auth/login');
    await learnerAgent
      .post('/auth/login')
      .send({ _csrf: learnerToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const forbiddenRes = await learnerAgent.get('/trainer/sessions');
    expect(forbiddenRes.status).toBe(403);
  });

  it('logs out and clears session cookie', async () => {
    const agent = request.agent(app);

    // Login
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'coordinator@workshophouse.test', password: 'Password123!' });

    // Verify logged in
    const checkRes = await agent.get('/coordinator/sessions');
    expect(checkRes.status).toBe(200);

    // Logout - need CSRF token from page
    const pageRes = await agent.get('/coordinator/sessions');
    const csrfMatch = pageRes.text.match(/name="_csrf" value="([^"]+)"/);
    const logoutRes = await agent
      .post('/auth/logout')
      .send(csrfMatch ? { _csrf: csrfMatch[1] } : {});
    expect(logoutRes.status).toBe(302);
    expect(logoutRes.header.location).toBe('/auth/login');

    // Access coordinator route again -> should redirect to login
    const afterLogoutRes = await agent.get('/coordinator/sessions');
    expect(afterLogoutRes.status).toBe(302);
    expect(afterLogoutRes.header.location).toBe('/auth/login');
  });
});
