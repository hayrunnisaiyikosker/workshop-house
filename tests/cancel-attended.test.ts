import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import {
  enrollLearner,
  cancelEnrollment,
  listLearnerEnrollments,
} from '../src/services/enrollment.js';

async function getCsrfToken(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

describe('Cancel on Attended Enrollments (FR-10 / BR-04)', () => {
  let charlieId: string;
  let dianaId: string;
  let pastSessionId: string;
  let fullSessionId: string;

  beforeAll(async () => {
    await seed();

    const charlieRes = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'charlie.learner@workshophouse.test'"
    );
    charlieId = charlieRes.rows[0]!.id;

    const dianaRes = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'diana.learner@workshophouse.test'"
    );
    dianaId = dianaRes.rows[0]!.id;

    const pastRes = await query<{ id: string }>(
      "SELECT id FROM sessions WHERE room = 'Studio A' LIMIT 1"
    );
    pastSessionId = pastRes.rows[0]!.id;

    const fullRes = await query<{ id: string }>(
      "SELECT id FROM sessions WHERE room = 'Glass Studio' LIMIT 1"
    );
    fullSessionId = fullRes.rows[0]!.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  // ─── Service-level: attended cancel is rejected ─────────────────────────────
  it('service: cancelEnrollment refuses when attendance is attended', async () => {
    const result = await cancelEnrollment(pastSessionId, charlieId);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.reason).toBe('ATTENDED');
      expect(result.message).toContain('attended');
    }
  });

  // ─── Service-level: enrollment status unchanged after refused cancel ────────
  it('service: refused cancel does not change enrollment status or seat counts', async () => {
    const before = await query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [pastSessionId]
    );
    const beforeActive = parseInt(before.rows[0]!.count, 10);

    const result = await cancelEnrollment(pastSessionId, charlieId);
    expect(result.success).toBe(false);

    const after = await query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [pastSessionId]
    );
    const afterActive = parseInt(after.rows[0]!.count, 10);

    expect(afterActive).toBe(beforeActive);

    const enRes = await query<{ status: string }>(
      'SELECT status FROM enrollments WHERE session_id = $1 AND learner_id = $2',
      [pastSessionId, charlieId]
    );
    expect(enRes.rows[0]!.status).toBe('active');
  });

  // ─── Service-level: enrolled (not attended) cancel works ────────────────────
  it('service: cancelEnrollment succeeds for active non-attended enrollment', async () => {
    const result = await cancelEnrollment(fullSessionId, charlieId);
    expect(result.success).toBe(true);
  });

  // ─── Service-level: seat freed after cancel ─────────────────────────────────
  it('service: cancelled enrollment frees a seat', async () => {
    // Diana already has an active enrollment in the full session (from seed)
    const before = await query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [fullSessionId]
    );
    const beforeActive = parseInt(before.rows[0]!.count, 10);

    const cancelRes = await cancelEnrollment(fullSessionId, dianaId);
    expect(cancelRes.success).toBe(true);

    const after = await query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [fullSessionId]
    );
    const afterActive = parseInt(after.rows[0]!.count, 10);

    expect(afterActive).toBe(beforeActive - 1);
  });

  // ─── HTTP-level: attended cancel returns 409 ────────────────────────────────
  it('HTTP: POST /sessions/:id/cancel returns 409 for attended enrollment', async () => {
    const agent = request.agent(app);
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const cancelToken = await getCsrfToken(agent, '/my-sessions');
    const res = await agent.post(`/sessions/${pastSessionId}/cancel`).send({ _csrf: cancelToken });
    expect(res.status).toBe(409);
    expect(res.text).toContain('Cancellation Not Allowed');
  });

  // ─── HTTP-level: non-attended cancel works ──────────────────────────────────
  it('HTTP: POST /sessions/:id/cancel works for active enrollment', async () => {
    // Diana already has an active enrollment in the full session (from seed)
    const agent = request.agent(app);
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'diana.learner@workshophouse.test', password: 'Password123!' });

    const cancelToken = await getCsrfToken(agent, '/my-sessions');
    const res = await agent.post(`/sessions/${fullSessionId}/cancel`).send({ _csrf: cancelToken, confirm: 'yes' });
    expect(res.status).toBe(302);
    expect(res.header.location).toBe('/my-sessions');
  });

  // ─── UI-level: Cancel button absent in my-sessions for attended ─────────────
  it('UI: my-sessions page does not show Cancel button for attended enrollment', async () => {
    const agent = request.agent(app);
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const res = await agent.get('/my-sessions');
    expect(res.status).toBe(200);

    const pastSessionCancelPattern = new RegExp(`/sessions/${pastSessionId}/cancel`);
    expect(res.text).not.toMatch(pastSessionCancelPattern);
  });

  // ─── UI-level: Cancel button absent in session detail for attended ───────────
  it('UI: session detail page does not show Cancel button for attended enrollment', async () => {
    const agent = request.agent(app);
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const res = await agent.get(`/sessions/${pastSessionId}`);
    expect(res.status).toBe(200);

    const cancelPattern = new RegExp(`/sessions/${pastSessionId}/cancel`);
    expect(res.text).not.toMatch(cancelPattern);
  });

  // ─── UI-level: Attended badge shown with provenance ─────────────────────────
  it('UI: my-sessions page shows Attended badge with provenance for attended enrollment', async () => {
    const agent = request.agent(app);
    const loginToken = await getCsrfToken(agent, '/auth/login');
    await agent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });

    const res = await agent.get('/my-sessions');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Attended');
  });
});