import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { enrollLearner, listLearnerEnrollments } from '../src/services/enrollment.js';
import { releaseExpiredHolds, markPaid, getPaymentState } from '../src/services/payments.js';

describe('24-hour seat hold', () => {
  let sessionId: string;
  let learnerId: string;
  let enrollmentId: string;

  beforeAll(async () => {
    await seed();
    learnerId = (await query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'diana.learner@workshophouse.test'"
    )).rows[0]!.id;
    const s = (await query<{ id: string; course_id: string }>(
      "SELECT id, course_id FROM sessions WHERE room = 'Studio B'"
    )).rows[0]!;
    sessionId = s.id;
    await query('UPDATE courses SET price_try = 500 WHERE id = $1', [s.course_id]);
    await query('DELETE FROM enrollments WHERE session_id = $1 AND learner_id = $2', [sessionId, learnerId]);
    const r = await enrollLearner(sessionId, learnerId);
    if (!r.success) throw new Error(r.message);
    enrollmentId = r.enrollmentId;
  });

  afterAll(async () => {
    await pool.end();
  });

  const mine = async () =>
    (await listLearnerEnrollments(learnerId)).find((e) => e.session_id === sessionId)!;

  it('holds the seat but hides the check-in code until paid', async () => {
    const e = await mine();
    expect(e.status).toBe('active');
    expect(e.payment_pending).toBe(true);
    expect(e.checkin_code).toBe('');
  });

  it('releases an unpaid seat after the deadline', async () => {
    await query("UPDATE enrollments SET payment_due_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [enrollmentId]);
    await releaseExpiredHolds();
    expect((await mine()).status).toBe('cancelled');
    expect((await getPaymentState(enrollmentId)).expired).toBe(true);
    expect(await markPaid(enrollmentId)).toBe(false);
  });

  it('keeps a paid seat', async () => {
    await enrollLearner(sessionId, learnerId);
    expect(await markPaid(enrollmentId)).toBe(true);
    await releaseExpiredHolds();
    const e = await mine();
    expect(e.status).toBe('active');
    expect(e.payment_pending).toBe(false);
  });
});
