import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

type Agent = ReturnType<typeof request.agent>;
const token = async (a: Agent, url: string) => (await a.get(url)).text.match(/name="_csrf" value="([^"]+)"/)![1]!;

async function signIn(who: string): Promise<{ a: Agent }> {
  const a = request.agent(app);
  const _csrf = await token(a, '/auth/login');
  await a.post('/auth/login').type('form').send({ _csrf, email: `${who}@workshophouse.test`, password: 'Password123!' });
  return { a };
}

describe('Course materials', () => {
  let courseId: string;

  beforeAll(async () => {
    await seed();
    courseId = (await query<{ id: string }>("SELECT id FROM courses WHERE title LIKE '%Knitting%'")).rows[0]!.id;
  });

  afterAll(async () => {
    await seed();
    await pool.end();
  });

  it('lets the course trainer upload a real file and rejects a disguised one', async () => {
    const { a } = await signIn('alice.trainer');
    const url = `/courses/${courseId}/materials`;
    const _csrf = await token(a, url);
    const add = (name: string, body: string) =>
      a.post(url).field('_csrf', _csrf).field('kind', 'guide').field('title', 'Cast-on guide')
        .attach('file', Buffer.from(body), name);

    await add('fake.pdf', '<script>alert(1)</script>');
    expect((await query('SELECT 1 FROM course_materials')).rows).toHaveLength(0);
    await add('guide.pdf', '%PDF-1.4 test');
    expect((await query('SELECT 1 FROM course_materials')).rows).toHaveLength(1);
  });

  it('protects downloads and management', async () => {
    const id = (await query<{ id: string }>('SELECT id FROM course_materials')).rows[0]!.id;
    const owner = await signIn('alice.trainer');
    expect((await owner.a.get(`/materials/${id}/file`)).status).toBe(200);

    const other = await signIn('bob.trainer');
    expect((await other.a.get(`/materials/${id}/file`)).status).toBe(403);

    expect((await request(app).get(`/materials/${id}/file`)).status).not.toBe(200);

    const enrolled = await signIn('charlie.learner');
    expect((await enrolled.a.get(`/materials/${id}/file`)).status).toBe(200);
    const _csrf = await token(enrolled.a, '/profile');
    expect((await enrolled.a.post(`/materials/${id}/delete`).type('form').send({ _csrf })).status).toBe(403);
  });

  it('offers materials to an enrolled learner even without a session link', async () => {
    const row = (await query<{ session_id: string }>(
      `SELECT e.session_id FROM enrollments e JOIN users u ON u.id = e.learner_id
       JOIN sessions s ON s.id = e.session_id
       WHERE u.email = 'charlie.learner@workshophouse.test' AND e.status = 'active'
         AND s.resource_url IS NULL LIMIT 1`
    )).rows[0]!;
    const { a } = await signIn('charlie.learner');
    for (const url of [`/sessions/${row.session_id}`, '/my-sessions']) {
      expect((await a.get(url)).text).toContain(`/sessions/${row.session_id}/materials`);
    }
  });
});
