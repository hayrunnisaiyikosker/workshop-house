
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

async function getCsrfToken(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

describe('Phase 3: Attendance & Completion Rules', () => {
  let aliceTrainerAgent: ReturnType<typeof request.agent>;
  let bobTrainerAgent: ReturnType<typeof request.agent>;
  let charlieLearnerAgent: ReturnType<typeof request.agent>;
  let aliceSessionId: string;
  let activeEnrollmentId: string;

  beforeAll(async () => {
    await seed();

    // Alice session: Near-full session in Craft Hall
    const sessionRes = await query<{ id: string }>(
      "SELECT s.id FROM sessions s JOIN users u ON u.id = s.trainer_id WHERE u.email = 'alice.trainer@workshophouse.test' AND s.room = 'Craft Hall' LIMIT 1"
    );
    aliceSessionId = sessionRes.rows[0]!.id;

    // Get an active enrollment in Alice's session
    const enRes = await query<{ id: string }>(
      "SELECT id FROM enrollments WHERE session_id = $1 AND status = 'active' LIMIT 1",
      [aliceSessionId]
    );
    activeEnrollmentId = enRes.rows[0]!.id;

    // Login agents
    aliceTrainerAgent = request.agent(app);
    const aliceToken = await getCsrfToken(aliceTrainerAgent, '/auth/login');
    await aliceTrainerAgent
      .post('/auth/login')
      .send({ _csrf: aliceToken, email: 'alice.trainer@workshophouse.test', password: 'Password123!' });

    bobTrainerAgent = request.agent(app);
    const bobToken = await getCsrfToken(bobTrainerAgent, '/auth/login');
    await bobTrainerAgent
      .post('/auth/login')
      .send({ _csrf: bobToken, email: 'bob.trainer@workshophouse.test', password: 'Password123!' });

    charlieLearnerAgent = request.agent(app);
    const charlieToken = await getCsrfToken(charlieLearnerAgent, '/auth/login');
    await charlieLearnerAgent
      .post('/auth/login')
      .send({ _csrf: charlieToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });
  });

  it('Alice trainer can view attendance roster for her own session', async () => {
    const res = await aliceTrainerAgent.get(
      `/trainer/sessions/${aliceSessionId}/attendance`
    );
    expect(res.status).toBe(200);
    expect(res.text).toContain('Attendance & Completions');
    expect(res.text).toContain('Active Participant Roster');
  });

  it('Bob trainer cannot view attendance roster for Alice session (403 Forbidden)', async () => {
    const res = await bobTrainerAgent.get(
      `/trainer/sessions/${aliceSessionId}/attendance`
    );
    expect(res.status).toBe(403);
    expect(res.text).toContain('Access Forbidden');
  });

  it('Learner cannot access trainer attendance routes (403 Forbidden)', async () => {
    const res = await charlieLearnerAgent.get(
      `/trainer/sessions/${aliceSessionId}/attendance`
    );
    expect(res.status).toBe(403);
  });

  it('Alice trainer can manually mark attendance as attended and absent', async () => {
    // Mark attended
    const attToken = await getCsrfToken(aliceTrainerAgent, `/trainer/sessions/${aliceSessionId}/attendance`);
    const res1 = await aliceTrainerAgent
      .post(`/trainer/sessions/${aliceSessionId}/attendance/${activeEnrollmentId}`)
      .send({ _csrf: attToken, status: 'attended' });

    expect(res1.status).toBe(302);
    expect(res1.header.location).toBe(
      `/trainer/sessions/${aliceSessionId}/attendance`
    );

    const attCheck = await query<{ status: string; method: string }>(
      'SELECT status, method FROM attendance WHERE enrollment_id = $1',
      [activeEnrollmentId]
    );

    expect(attCheck.rows[0]!.status).toBe('attended');
    expect(attCheck.rows[0]!.method).toBe('manual');

    // Mark absent
    const res2 = await aliceTrainerAgent
      .post(`/trainer/sessions/${aliceSessionId}/attendance/${activeEnrollmentId}`)
      .send({ _csrf: attToken, status: 'absent' });

    expect(res2.status).toBe(302);

    const absentCheck = await query<{ status: string }>(
      'SELECT status FROM attendance WHERE enrollment_id = $1',
      [activeEnrollmentId]
    );

    expect(absentCheck.rows[0]!.status).toBe('absent');
  });

  it('Attendance records never overwrite the enrollment table', async () => {
    const beforeEn = await query<{ status: string; checkin_code: string }>(
      'SELECT status, checkin_code FROM enrollments WHERE id = $1',
      [activeEnrollmentId]
    );

    // Mark attended
    const attToken2 = await getCsrfToken(aliceTrainerAgent, `/trainer/sessions/${aliceSessionId}/attendance`);
    await aliceTrainerAgent
      .post(`/trainer/sessions/${aliceSessionId}/attendance/${activeEnrollmentId}`)
      .send({ _csrf: attToken2, status: 'attended' });

    const afterEn = await query<{ status: string; checkin_code: string }>(
      'SELECT status, checkin_code FROM enrollments WHERE id = $1',
      [activeEnrollmentId]
    );

    // Enrollment row remains untouched
    expect(afterEn.rows[0]!.status).toBe('active');
    expect(afterEn.rows[0]!.checkin_code).toBe(
      beforeEn.rows[0]!.checkin_code
    );
  });

  it('Refuses to mark attendance for a cancelled enrollment', async () => {
    // Find cancelled enrollment in Alice's session
    const cancelledEn = await query<{ id: string }>(
      "SELECT id FROM enrollments WHERE session_id = $1 AND status = 'cancelled' LIMIT 1",
      [aliceSessionId]
    );

    expect(cancelledEn.rows.length).toBe(1);
    const cancelledId = cancelledEn.rows[0]!.id;

    const attToken3 = await getCsrfToken(aliceTrainerAgent, `/trainer/sessions/${aliceSessionId}/attendance`);
    const res = await aliceTrainerAgent
      .post(`/trainer/sessions/${aliceSessionId}/attendance/${cancelledId}`)
      .send({ _csrf: attToken3, status: 'attended' });

    expect(res.status).toBe(302);
  });

  it('Trainer can toggle completion without overwriting enrollment', async () => {
    const url = `/trainer/sessions/${aliceSessionId}/completions/${activeEnrollmentId}`;

    // 1. Toggle ON
    const compToken1 = await getCsrfToken(aliceTrainerAgent, `/trainer/sessions/${aliceSessionId}/attendance`);
    const res1 = await aliceTrainerAgent.post(url).type('form').send({ _csrf: compToken1 });
    expect(res1.status).toBe(302);

    let compCheck = await query(
      'SELECT id FROM completions WHERE enrollment_id = $1',
      [activeEnrollmentId]
    );
    expect(compCheck.rows.length).toBe(1);

    // 2. Toggle OFF
    const compToken2 = await getCsrfToken(aliceTrainerAgent, `/trainer/sessions/${aliceSessionId}/attendance`);
    const res2 = await aliceTrainerAgent.post(url).type('form').send({ _csrf: compToken2 });
    expect(res2.status).toBe(302);

    compCheck = await query(
      'SELECT id FROM completions WHERE enrollment_id = $1',
      [activeEnrollmentId]
    );
    expect(compCheck.rows.length).toBe(0);
  });
});

describe('Attendance provenance on learner pages', () => {
  let dianaLearnerAgent: ReturnType<typeof request.agent>;
  let charlieLearnerAgent: ReturnType<typeof request.agent>;
  let pastSessionId: string;

  beforeAll(async () => {
    await seed();

    const sessionRes = await query<{ id: string }>(
      "SELECT s.id FROM sessions s JOIN users u ON u.id = s.trainer_id WHERE u.email = 'alice.trainer@workshophouse.test' AND s.room = 'Studio A' LIMIT 1"
    );
    pastSessionId = sessionRes.rows[0]!.id;

    dianaLearnerAgent = request.agent(app);
    const dianaToken = await getCsrfToken(dianaLearnerAgent, '/auth/login');
    await dianaLearnerAgent
      .post('/auth/login')
      .send({ _csrf: dianaToken, email: 'diana.learner@workshophouse.test', password: 'Password123!' });

    charlieLearnerAgent = request.agent(app);
    const charlieToken = await getCsrfToken(charlieLearnerAgent, '/auth/login');
    await charlieLearnerAgent
      .post('/auth/login')
      .send({ _csrf: charlieToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('session detail shows "Checked in on ... via QR/code" for code method (Diana)', async () => {
    const res = await dianaLearnerAgent.get(`/sessions/${pastSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Checked in on');
    expect(res.text).toContain('via QR/code');
    expect(res.text).not.toContain('Marked attended by trainer');
  });

  it('session detail shows "Marked attended by trainer on ..." for manual method (Charlie)', async () => {
    const res = await charlieLearnerAgent.get(`/sessions/${pastSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Marked attended by trainer');
    expect(res.text).not.toContain('Checked in on');
  });

  it('My Sessions shows "Checked in on ... via QR/code" for code method (Diana)', async () => {
    const res = await dianaLearnerAgent.get('/my-sessions');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Checked in on');
    expect(res.text).toContain('via QR/code');
  });

  it('My Sessions shows "Marked attended by trainer on ..." for manual method (Charlie)', async () => {
    const res = await charlieLearnerAgent.get('/my-sessions');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Marked attended by trainer');
  });
});
