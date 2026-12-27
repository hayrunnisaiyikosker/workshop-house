import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { enrollLearner } from '../src/services/enrollment.js';
import { suspendSession } from '../src/services/admin.js';

async function csrf(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  return res.text.match(/name="_csrf" value="([^"]+)"/)?.[1] ?? '';
}

describe('Coordinator safeguards', () => {
  const agent = request.agent(app);
  let sessionId: string;

  beforeAll(async () => {
    await seed();
    sessionId = (await query<{ id: string }>("SELECT id FROM sessions WHERE room = 'Glass Studio'")).rows[0]!.id;
    const _csrf = await csrf(agent, '/auth/login');
    await agent.post('/auth/login').type('form').send({
      _csrf, email: 'coordinator@workshophouse.test', password: 'Password123!',
    });
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('does not delete a session that has enrollments', async () => {
    const _csrf = await csrf(agent, `/coordinator/sessions/${sessionId}/delete`);
    await agent.post(`/coordinator/sessions/${sessionId}/delete`).type('form').send({ _csrf });
    const row = await query('SELECT 1 FROM sessions WHERE id = $1', [sessionId]);
    expect(row.rows).toHaveLength(1);
  });

  it('refuses booking on a suspended session', async () => {
    const s = (await query<{ id: string }>("SELECT id FROM sessions WHERE room = 'Studio B'")).rows[0]!;
    const diana = (await query<{ id: string }>("SELECT id FROM users WHERE email = 'diana.learner@workshophouse.test'")).rows[0]!;
    await suspendSession(s.id, 'Trainer unavailable');
    const result = await enrollLearner(s.id, diana.id);
    expect(result).toMatchObject({ success: false });
  });

  it('keeps role preview read-only', async () => {
    let _csrf = await csrf(agent, '/dashboard');
    await agent.post('/preview').type('form').send({ _csrf, role: 'learner' });
    expect((await agent.get('/coordinator/users')).status).toBe(403);
    _csrf = await csrf(agent, '/home');
    const blocked = await agent.post(`/coordinator/sessions/${sessionId}/suspend`).type('form').send({ _csrf });
    expect(blocked.headers['location']).toBe('/home');
    await agent.post('/preview/exit').type('form').send({ _csrf });
    expect((await agent.get('/coordinator/users')).status).toBe(200);
  });
});
