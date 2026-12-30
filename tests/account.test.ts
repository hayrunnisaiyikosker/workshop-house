import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

async function csrf(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  return res.text.match(/name="_csrf" value="([^"]+)"/)?.[1] ?? '';
}

describe('Learner registration and profile', () => {
  const email = 'new.learner@workshophouse.test';
  const agent = request.agent(app);

  beforeAll(async () => {
    await seed();
    await query('DELETE FROM users WHERE email = $1', [email]);
  });

  afterAll(async () => {
    await query('DELETE FROM users WHERE email = $1', [email]);
    await pool.end();
  });

  it('rejects mismatched passwords', async () => {
    const _csrf = await csrf(agent, '/auth/register');
    const res = await agent.post('/auth/register').type('form').send({
      _csrf, name: 'New Learner', email, password: 'Maple-river-42', confirm_password: 'different1',
    });
    expect(res.status).toBe(422);
    expect(res.text).toContain('Passwords do not match');
  });

  it('always creates a learner, even if a role is posted', async () => {
    const _csrf = await csrf(agent, '/auth/register');
    const res = await agent.post('/auth/register').type('form').send({
      _csrf, name: 'New Learner', email, role: 'coordinator',
      password: 'Maple-river-42', confirm_password: 'Maple-river-42',
    });
    expect(res.status).toBe(302);
    const row = await query<{ role: string }>('SELECT role FROM users WHERE email = $1', [email]);
    expect(row.rows[0]?.role).toBe('learner');
  });

  it('saves participation requirements', async () => {
    const _csrf = await csrf(agent, '/profile');
    const res = await agent.post('/profile').type('form').send({
      _csrf, name: 'New Learner', access_needs: 'Accessible seating', access_note: '',
    });
    expect(res.status).toBe(302);
    const row = await query<{ access_needs: string[] }>(
      'SELECT access_needs FROM users WHERE email = $1',
      [email]
    );
    expect(row.rows[0]?.access_needs).toEqual(['Accessible seating']);
  });
});
