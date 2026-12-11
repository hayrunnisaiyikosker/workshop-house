import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { markAttendanceManual } from '../src/services/attendance.js';

describe('Trainer Manual Attendance Before Session Start (Report-Only)', () => {
  let trainerId: string;
  let futureSessionId: string;
  let activeEnrollmentId: string;

  beforeAll(async () => {
    await seed();

    const res = await query<{
      trainer_id: string;
      session_id: string;
      enrollment_id: string;
    }>(
      `SELECT s.trainer_id, s.id AS session_id, e.id AS enrollment_id
       FROM sessions s
       JOIN enrollments e ON e.session_id = s.id
       WHERE s.starts_at > NOW() AND e.status = 'active'
       LIMIT 1`
    );

    trainerId = res.rows[0]!.trainer_id;
    futureSessionId = res.rows[0]!.session_id;
    activeEnrollmentId = res.rows[0]!.enrollment_id;
  });

  afterAll(async () => {
    await pool.end();
  });

  it('documents that markAttendanceManual currently succeeds before the session starts', async () => {
    // known limitation, rule decision pending:
    // markAttendanceManual checks trainer ownership and active enrollment status,
    // but does not guard against marking attendance before session starts_at.
    const result = await markAttendanceManual(
      futureSessionId,
      activeEnrollmentId,
      'attended',
      trainerId,
      'trainer'
    );

    expect(result).toEqual({ success: true });
  });
});
