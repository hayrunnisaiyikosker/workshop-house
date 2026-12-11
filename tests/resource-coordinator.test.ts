import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { loginAgent, postWithCsrf } from './helpers/csrf.js';

const MSG = 'Enter a full link starting with https://';

describe('Coordinator session form - delivery mode & meeting link validation', () => {
  let agent: ReturnType<typeof request.agent>;
  let courseId: string;
  let trainerId: string;

  beforeAll(async () => {
    await seed();
    courseId = (await query<{ id: string }>('SELECT id FROM courses LIMIT 1')).rows[0]!.id;
    trainerId = (await query<{ id: string }>("SELECT id FROM users WHERE role = 'trainer' LIMIT 1")).rows[0]!.id;
    agent = await loginAgent(app, 'coordinator@workshophouse.test');
  });

  afterAll(async () => {
    await pool.end();
  });

  const week = 7 * 24 * 60 * 60 * 1000;
  const baseBody = (overrides: Record<string, string> = {}): Record<string, string> => ({
    course_id: courseId,
    trainer_id: trainerId,
    starts_at: new Date(Date.now() + week).toISOString().slice(0, 16),
    ends_at: new Date(Date.now() + week + 4 * 60 * 60 * 1000).toISOString().slice(0, 16),
    capacity: '20',
    delivery_mode: 'online',
    ...overrides,
  });

  const postCreate = (overrides: Record<string, string>) =>
    postWithCsrf(agent, '/coordinator/sessions/new', '/coordinator/sessions/new', baseBody(overrides));

  const postEdit = async (overrides: Record<string, string>) => {
    const id = (await query<{ id: string }>('SELECT id FROM sessions LIMIT 1')).rows[0]!.id;
    const res = await postWithCsrf(
      agent,
      '/coordinator/sessions/new',
      `/coordinator/sessions/${id}/edit`,
      baseBody(overrides)
    );
    return { res, id };
  };

  for (const [name, url] of [
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,x'],
    ['ftp://', 'ftp://x'],
    ['scheme-less', 'www.example.org'],
  ] as const) {
    it(`create rejects meeting_url ${name}`, async () => {
      const res = await postCreate({ meeting_url: url });
      expect(res.status).toBe(422);
      expect(res.text).toContain(MSG);
    });

    it(`edit rejects meeting_url ${name}`, async () => {
      const { res } = await postEdit({ meeting_url: url });
      expect(res.status).toBe(422);
      expect(res.text).toContain(MSG);
    });
  }

  it('create accepts meeting_url https:', async () => {
    const res = await postCreate({ meeting_url: 'https://example.org/x' });
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/coordinator/sessions');
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE meeting_url = $1 LIMIT 1',
      ['https://example.org/x']
    );
    expect(check.rows[0]!.meeting_url).toBe('https://example.org/x');
  });

  it('create accepts meeting_url http:', async () => {
    const res = await postCreate({ meeting_url: 'http://example.org/x' });
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE meeting_url = $1 LIMIT 1',
      ['http://example.org/x']
    );
    expect(check.rows[0]!.meeting_url).toBe('http://example.org/x');
  });

  it('create accepts empty meeting_url (stored as NULL)', async () => {
    const res = await postCreate({ meeting_url: '' });
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions ORDER BY created_at DESC LIMIT 1'
    );
    expect(check.rows[0]!.meeting_url).toBeNull();
  });

  it('edit accepts meeting_url https:', async () => {
    const { res, id } = await postEdit({ meeting_url: 'https://example.org/edited' });
    expect(res.status).toBe(302);
    const check = await query<{ meeting_url: string | null }>(
      'SELECT meeting_url FROM sessions WHERE id = $1',
      [id]
    );
    expect(check.rows[0]!.meeting_url).toBe('https://example.org/edited');
  });
});