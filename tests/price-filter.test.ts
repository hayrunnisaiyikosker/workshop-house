import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { listSessionsPage } from '../src/services/sessions.js';
import { sessionFilterSchema } from '../src/validation/sessionFilters.js';

const titles = async (q: Record<string, string>) =>
  [...new Set((await listSessionsPage(sessionFilterSchema.parse(q))).items.map((s) => s.course_title))];

describe('Price filters', () => {
  beforeAll(async () => {
    await seed();
    await query("UPDATE courses SET price_try = 400 WHERE title ILIKE '%knitting%'");
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('separates free and paid and applies the range with other filters', async () => {
    expect(await titles({ price: 'paid' })).toEqual([expect.stringContaining('Knitting')]);
    expect(await titles({ price: 'free' })).toEqual([expect.stringContaining('Glass')]);
    expect(await titles({ min_price: '100', max_price: '500' })).toEqual([expect.stringContaining('Knitting')]);
    expect(await titles({ min_price: '500' })).toEqual([]);
    expect(await titles({ price: 'paid', q: 'glass' })).toEqual([]);
  });

  it('reports a reversed range and shows real prices', async () => {
    const res = await request(app).get('/sessions?min_price=500&max_price=10');
    expect(res.text).toContain('the price range was not applied');
    expect(res.text).toContain('₺400.00');
    expect((await request(app).get('/home')).text).toContain('₺400.00');
  });

  it('shows no account or password on the sign-in screen', async () => {
    const res = await request(app).get('/auth/login');
    expect(res.text).not.toContain('Password123');
    expect(res.text).not.toContain('@workshophouse.test');
  });
});
