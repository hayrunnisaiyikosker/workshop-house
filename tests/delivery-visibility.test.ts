import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

const MEET_URL = 'https://meet.example.org/abc';

describe('Delivery mode & join-link visibility', () => {
  let coordinatorAgent: ReturnType<typeof request.agent>;
  let aliceAgent: ReturnType<typeof request.agent>;
  let bobAgent: ReturnType<typeof request.agent>;
  let charlieAgent: ReturnType<typeof request.agent>;
  let fionaAgent: ReturnType<typeof request.agent>;
  let dianaAgent: ReturnType<typeof request.agent>;
  let onlineSessionId: string;
  let inPersonSessionId: string;
  let allDefaultInPerson: boolean;

  beforeAll(async () => {
    await seed();

    // Existing rows default to in_person (checked BEFORE any modification).
    const modes = await query<{ delivery_mode: string }>('SELECT delivery_mode FROM sessions');
    allDefaultInPerson = modes.rows.every((r) => r.delivery_mode === 'in_person');

    // Craft Hall: Fiona active, Diana cancelled, Charlie not enrolled. Make it online.
    const onlineRes = await query<{ id: string }>(
      "SELECT s.id FROM sessions s JOIN users u ON u.id = s.trainer_id WHERE u.email = 'alice.trainer@workshophouse.test' AND s.room = 'Craft Hall' LIMIT 1"
    );
    onlineSessionId = onlineRes.rows[0]!.id;
    await query("UPDATE sessions SET delivery_mode = 'online', meeting_url = $1 WHERE id = $2", [
      MEET_URL,
      onlineSessionId,
    ]);

    // Studio B (Bob's upcoming) stays in_person for the negative checks.
    const inPersonRes = await query<{ id: string }>("SELECT id FROM sessions WHERE room = 'Studio B' LIMIT 1");
    inPersonSessionId = inPersonRes.rows[0]!.id;

    const login = async (email: string) => {
      const agent = request.agent(app);
      await agent.post('/auth/login').send({ email, password: 'Password123!' });
      return agent;
    };
    coordinatorAgent = await login('coordinator@workshophouse.test');
    aliceAgent = await login('alice.trainer@workshophouse.test');
    bobAgent = await login('bob.trainer@workshophouse.test');
    charlieAgent = await login('charlie.learner@workshophouse.test');
    fionaAgent = await login('fiona.learner@workshophouse.test');
    dianaAgent = await login('diana.learner@workshophouse.test');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('existing rows default to in_person', () => {
    expect(allDefaultInPerson).toBe(true);
  });

  it('guest sees "shared after you enroll" but not the link', async () => {
    const res = await request(app).get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('The link is shared after you enroll.');
    expect(res.text).not.toContain(MEET_URL);
  });

  it('non-enrolled learner (Charlie) cannot see the link', async () => {
    const res = await charlieAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('The link is shared after you enroll.');
    expect(res.text).not.toContain(MEET_URL);
  });

  it('actively enrolled learner (Fiona) sees the join link', async () => {
    const res = await fionaAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Join link');
    expect(res.text).toContain(MEET_URL);
  });

  it('cancelled learner (Diana) cannot see the link', async () => {
    const res = await dianaAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('The link is shared after you enroll.');
    expect(res.text).not.toContain(MEET_URL);
  });

  it('session trainer (Alice) sees the join link', async () => {
    const res = await aliceAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Join link');
    expect(res.text).toContain(MEET_URL);
  });

  it('a different trainer (Bob) cannot see the link', async () => {
    const res = await bobAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('The link is shared after you enroll.');
    expect(res.text).not.toContain(MEET_URL);
  });

  it('coordinator sees the join link', async () => {
    const res = await coordinatorAgent.get(`/sessions/${onlineSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('Join link');
    expect(res.text).toContain(MEET_URL);
  });

  it('My Sessions: enrolled learner sees join link, cancelled learner does not', async () => {
    const fiona = await fionaAgent.get('/my-sessions');
    expect(fiona.status).toBe(200);
    expect(fiona.text).toContain(MEET_URL);
    expect(fiona.text).toContain('Join link');

    const diana = await dianaAgent.get('/my-sessions');
    expect(diana.status).toBe(200);
    expect(diana.text).toContain('The link is shared after you enroll.');
    expect(diana.text).not.toContain(MEET_URL);
  });

  it('in_person session never shows a join link', async () => {
    const res = await coordinatorAgent.get(`/sessions/${inPersonSessionId}`);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('Join link');
  });

  it('CHECK constraint rejects meeting_url on in_person session', async () => {
    await expect(
      query('UPDATE sessions SET meeting_url = $1 WHERE id = $2', [MEET_URL, inPersonSessionId])
    ).rejects.toThrow();
  });
});
