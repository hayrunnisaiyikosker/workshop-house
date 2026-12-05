import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

describe('Coordinator session form - delivery mode & meeting link validation', () => {
  let coordinatorAgent: ReturnType<typeof request.agent>;
  let courseId: string;
  let trainerId: string;

  beforeAll(async () => {
    await seed();

    const courseRes = await query<{ id: string }>('SELECT id FROM courses LIMIT 1');
    courseId = courseRes.rows[0]!.id;
    const trainerRes = await query<{ id: string }>("SELECT id FROM users WHERE role = 'trainer' LIMIT 1");
    trainerId = trainerRes.rows[0]!.id;

    coordinatorAgent = request.agent(app);
    await coordinatorAgent
      .post('/auth/login')
      .send({ email: 'coordinator@workshophouse.test', password: 'Password123!' });
  });

  afterAll(async () => {
    await pool.end();
  });

  async function postCreate(body: Record<string, string>) {
    return coordinatorAgent.post('/coordinator/sessions/new').send(body);
  }

  const baseBody = (overrides: Record<string, string> = {}) => ({
    course_id: courseId,
    trainer_id: trainerId,
    starts_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    ends_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000).toISOString().slice(0, 16),
    capacity: '20',
    ...overrides,
  });

  // ─── Reject unsafe meeting links ─────────────────────────────────────────────
  it('create rejects meeting_url javascript:', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'javascript:alert(1)' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('create rejects meeting_url data:', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'data:text/html,x' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('create rejects meeting_url ftp://', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'ftp://x' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('create rejects scheme-less meeting_url', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'www.example.org' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  // ─── Accept safe meeting links ───────────────────────────────────────────────
  it('create accepts meeting_url https:', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'https://example.org/x' }));
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/coordinator/sessions');
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE meeting_url = $1 LIMIT 1',
      ['https://example.org/x']
    );
    expect(check.rows[0]!.meeting_url).toBe('https://example.org/x');
  });

  it('create accepts meeting_url http:', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: 'http://example.org/x' }));
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE meeting_url = $1 LIMIT 1',
      ['http://example.org/x']
    );
    expect(check.rows[0]!.meeting_url).toBe('http://example.org/x');
  });

  it('create accepts empty meeting_url (cleared)', async () => {
    const res = await postCreate(baseBody({ delivery_mode: 'online', meeting_url: '' }));
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions ORDER BY starts_at DESC LIMIT 1'
    );
    expect(check.rows[0]!.meeting_url).toBeNull();
  });

  // ─── Edit form: same validation ─────────────────────────────────────────────
  it('edit rejects meeting_url javascript:', async () => {
    const sessionRes = await query<{ id: string }>('SELECT id FROM sessions LIMIT 1');
    const res = await coordinatorAgent
      .post(`/coordinator/sessions/${sessionRes.rows[0]!.id}/edit`)
      .send(baseBody({ delivery_mode: 'online', meeting_url: 'javascript:alert(1)' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('edit rejects meeting_url data:', async () => {
    const sessionRes = await query<{ id: string }>('SELECT id FROM sessions LIMIT 1');
    const res = await coordinatorAgent
      .post(`/coordinator/sessions/${sessionRes.rows[0]!.id}/edit`)
      .send(baseBody({ delivery_mode: 'online', meeting_url: 'data:text/html,x' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('edit rejects meeting_url ftp://', async () => {
    const sessionRes = await query<{ id: string }>('SELECT id FROM sessions LIMIT 1');
    const res = await coordinatorAgent
      .post(`/coordinator/sessions/${sessionRes.rows[0]!.id}/edit`)
      .send(baseBody({ delivery_mode: 'online', meeting_url: 'ftp://x' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('edit rejects scheme-less meeting_url', async () => {
    const sessionRes = await query<{ id: string }>('SELECT id FROM sessions LIMIT 1');
    const res = await coordinatorAgent
      .post(`/coordinator/sessions/${sessionRes.rows[0]!.id}/edit`)
      .send(baseBody({ delivery_mode: 'online', meeting_url: 'www.example.org' }));
    expect(res.status).toBe(422);
    expect(res.text).toContain('Enter a full link starting with https://');
  });

  it('edit accepts meeting_url https:', async () => {
    const sessionRes = await query<{ id: string }>('SELECT id FROM sessions LIMIT 1');
    const res = await coordinatorAgent
      .post(`/coordinator/sessions/${sessionRes.rows[0]!.id}/edit`)
      .send(baseBody({ delivery_mode: 'online', meeting_url: 'https://example.org/x' }));
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE id = $1',
      [sessionRes.rows[0]!.id]
    );
    expect(check.rows[0]!.meeting_url).toBe('https://example.org/x');
  });
});
