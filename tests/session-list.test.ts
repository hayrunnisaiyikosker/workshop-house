import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

describe('Session list: filters, pagination, views', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /sessions is public, shows the result count, and excludes past sessions', async () => {
    const res = await request(app).get('/sessions');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/\d+ workshops? found/);
    expect(res.text).not.toContain('Studio A');
  });

  it('invalid filter values fall back to defaults instead of failing', async () => {
    const res = await request(app).get('/sessions?delivery=bogus&page=abc&from=2026-13-45&course=x&q=a&q=b');
    expect(res.status).toBe(200);
  });

  it('keyword with SQL-like characters is handled safely', async () => {
    const res = await request(app).get(`/sessions?q=${encodeURIComponent("'; DROP TABLE sessions;-- %_")}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('No workshops match your filters');
  });

  it('delivery=online lists no in-person rows', async () => {
    const res = await request(app).get('/sessions?delivery=online');
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('data-delivery="in_person"');
  });

  it('free=1 hides full sessions', async () => {
    const res = await request(app).get('/sessions?free=1&view=list');
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('Glass Studio');
  });

  it('view=list renders a table and view=cards does not', async () => {
    const list = await request(app).get('/sessions?view=list');
    const cards = await request(app).get('/sessions?view=cards');
    expect(list.text).toContain('<table');
    expect(list.text).toContain('aria-current="true"');
    expect(cards.text).not.toContain('<table');
  });

  it('paginates 6 per page, keeps filters in links, redirects out-of-range pages', async () => {
    const base = await pool.query<{ course_id: string; trainer_id: string }>(
      'SELECT course_id, trainer_id FROM sessions LIMIT 1'
    );
    const { course_id, trainer_id } = base.rows[0]!;
    await pool.query(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity)
       SELECT $1::uuid, $2::uuid,
              NOW() + make_interval(days => g + 20),
              NOW() + make_interval(days => g + 20) + interval '2 hours',
              'Extra Room ' || g, 10
       FROM generate_series(1, 8) g`,
      [course_id, trainer_id]
    );
    const total = parseInt((await pool.query('SELECT COUNT(*) FROM sessions WHERE ends_at >= NOW()')).rows[0].count, 10);
    expect(total).toBeGreaterThanOrEqual(11);
    const pageCount = Math.ceil(total / 6);

    const page2 = await request(app).get('/sessions?page=2&view=list');
    expect(page2.status).toBe(200);
    expect(page2.text).toContain(`Showing 7-${Math.min(12, total)} of ${total}`);
    expect(page2.text).toContain('aria-current="page"');
    expect(page2.text).toContain('view=list');

    const beyond = await request(app).get('/sessions?page=999');
    expect(beyond.status).toBe(302);
    expect(beyond.headers['location']).toBe(
      pageCount > 1 ? `/sessions?page=${pageCount}` : '/sessions'
    );
  });
});