import { splitRefund, type RefundMethod } from './refunds.js';
import { releaseExpiredHolds, HOLD_HOURS } from './payments.js';
import crypto from 'node:crypto';
import { getClient, query } from '../db/pool.js';
import { isSafeHttpUrl, DEFAULT_COURSE_IMAGE } from './sessions.js';

/** Alphabet for check-in codes: no I, O, 0, 1 to avoid confusion */
const CHECKIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHECKIN_CODE_LENGTH = 8;

/**
 * Generate a cryptographically random 8-character check-in code from an
 * unambiguous alphabet (no I, O, 0, 1).  Returns upper-case.
 */
export function generateCheckinCode(): string {
  let code = '';
  for (let i = 0; i < CHECKIN_CODE_LENGTH; i++) {
    // crypto.randomInt is uniform; alphabet length 32 is a power-of-two, so
    // no modulo bias.
    code += CHECKIN_ALPHABET[crypto.randomInt(0, CHECKIN_ALPHABET.length)]!;
  }
  return code;
}

export type EnrollResult =
  | { success: true; enrollmentId: string; reactivated: boolean }
  | { success: false; reason: 'FULL' | 'ALREADY_ENROLLED' | 'NOT_FOUND' | 'SESSION_STARTED' | 'SUSPENDED' | 'OWN_SESSION'; message: string };

export type CancelResult =
  | { success: true }
  | {
      success: false;
      reason: 'NOT_FOUND' | 'SESSION_STARTED' | 'ATTENDED' | 'NOT_ENROLLED';
      message: string;
    };

export interface LearnerEnrollmentItem {
  enrollment_id: string;
  session_id: string;
  course_title: string;
  course_description: string;
  course_image_url: string;
  trainer_name: string;
  room: string;
  starts_at: Date;
  ends_at: Date;
  capacity: number;
  remaining_seats: number;
  status: 'active' | 'cancelled';
  enrolled_at: Date;
  cancelled_at: Date | null;
  checkin_code: string;
  /** resource_url is NULL when enrollment is not active (BR-08 fix). */
  resource_url: string | null;
  resource_url_is_safe: boolean;
  /** Delivery mode of the session. */
  delivery_mode: string;
  /** Online meeting link (only set when delivery_mode = online). */
  meeting_url: string | null;
  meeting_url_is_safe: boolean;
  can_view_meeting_link: boolean;
  can_view_resource: boolean;
  attendance_status: 'attended' | 'absent' | null;
  attendance_method: 'manual' | 'code' | null;
  attendance_marked_at: Date | null;
  completed: boolean;
  booking_state: string;
  payment_pending: boolean;
  payment_due_at: Date | null;
}

// Paid courses: the seat is held until the deadline (never past the session start)
const START_HOLD = `
  UPDATE enrollments e
  SET payment_due_at = CASE WHEN c.price_try > 0 AND e.paid_at IS NULL
        THEN LEAST(NOW() + make_interval(hours => $2::int), s.starts_at) END,
      payment_status = CASE WHEN c.price_try > 0 AND e.paid_at IS NULL THEN 'unpaid' ELSE 'not_required' END
  FROM sessions s JOIN courses c ON c.id = s.course_id
  WHERE e.id = $1 AND s.id = e.session_id`;

export async function enrollLearner(sessionId: string, learnerId: string): Promise<EnrollResult> {
  await releaseExpiredHolds();
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // BR-01: Lock the session row to serialize concurrent enrollments
    // has_started uses DB-side NOW() to avoid JS/pg timezone comparison issues
    const sessionRes = await client.query<{ capacity: number; has_started: boolean }>(
      'SELECT capacity, (NOW() >= starts_at) AS has_started FROM sessions WHERE id = $1 FOR UPDATE',
      [sessionId]
    );

    const session = sessionRes.rows[0];
    if (!session) {
      await client.query('ROLLBACK');
      return { success: false, reason: 'NOT_FOUND', message: 'Session not found.' };
    }

    // FR-07: Refuse enrollment if the session has already started
    if (session.has_started) {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'SESSION_STARTED',
        message: 'This session has already started. Enrollment is no longer possible.',
      };
    }

    const suspended = await client.query('SELECT 1 FROM sessions WHERE id = $1 AND suspended_at IS NOT NULL', [sessionId]);
    if (suspended.rows.length > 0) {
      await client.query('ROLLBACK');
      return { success: false, reason: 'SUSPENDED', message: 'This workshop is suspended. Booking is paused.' };
    }

    const own = await client.query('SELECT 1 FROM sessions WHERE id = $1 AND trainer_id = $2', [sessionId, learnerId]);
    if (own.rows.length > 0) {
      await client.query('ROLLBACK');
      return { success: false, reason: 'OWN_SESSION', message: 'You teach this session, so you cannot book a seat in it.' };
    }

    // Check if learner already has an enrollment row
    const existingEnrollmentRes = await client.query<{ id: string; status: 'active' | 'cancelled' }>(
      'SELECT id, status FROM enrollments WHERE session_id = $1 AND learner_id = $2',
      [sessionId, learnerId]
    );

    const existing = existingEnrollmentRes.rows[0];
    if (existing && existing.status === 'active') {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'ALREADY_ENROLLED',
        message: 'You are already actively enrolled in this session.',
      };
    }

    // Count active enrollments
    const activeCountRes = await client.query<{ count: string }>(
      "SELECT COUNT(*) AS count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [sessionId]
    );
    const activeCount = parseInt(activeCountRes.rows[0]?.count ?? '0', 10);

    // Check if session is full
    if (activeCount >= session.capacity) {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'FULL',
        message: `${session.capacity} of ${session.capacity} seats taken`,
      };
    }

    // Generate code with retry on unique collision
    let checkinCode = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      checkinCode = generateCheckinCode();
      const collision = await client.query<{ id: string }>(
        'SELECT id FROM enrollments WHERE checkin_code = $1',
        [checkinCode]
      );
      if ((collision.rowCount ?? 0) === 0) break;
      if (attempt === 4) {
        await client.query('ROLLBACK');
        throw new Error('Could not generate a unique check-in code after 5 attempts.');
      }
    }

    if (existing && existing.status === 'cancelled') {
      // Re-enrollment: reactivate the old row (no second row) — FR-11
      const updateRes = await client.query<{ id: string }>(
        `UPDATE enrollments 
         SET status = 'active', cancelled_at = NULL, enrolled_at = NOW(), checkin_code = $1
         WHERE id = $2
         RETURNING id`,
        [checkinCode, existing.id]
      );

      await client.query(START_HOLD, [existing.id, HOLD_HOURS]);
      await client.query('COMMIT');
      return { success: true, enrollmentId: updateRes.rows[0]!.id, reactivated: true };
    }

    // Brand new enrollment
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)
       RETURNING id`,
      [sessionId, learnerId, checkinCode]
    );

    await client.query(START_HOLD, [insertRes.rows[0]!.id, HOLD_HOURS]);
    await client.query('COMMIT');
    return { success: true, enrollmentId: insertRes.rows[0]!.id, reactivated: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function cancelEnrollment(
  sessionId: string,
  learnerId: string,
  refundTo: RefundMethod = 'card'
): Promise<CancelResult> {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Lock the session row to serialize with concurrent enrollment/cancellation
    const sessionRes = await client.query<{ has_started: boolean }>(
      'SELECT (NOW() >= starts_at) AS has_started FROM sessions WHERE id = $1 FOR UPDATE',
      [sessionId]
    );
    const session = sessionRes.rows[0];
    if (!session) {
      await client.query('ROLLBACK');
      return { success: false, reason: 'NOT_FOUND', message: 'Session not found.' };
    }

    // Lock the enrollment row and check attendance
    const enRes = await client.query<{
      id: string;
      status: 'active' | 'cancelled';
      attendance_status: 'attended' | 'absent' | null;
    }>(
      `SELECT e.id, e.status, a.status AS attendance_status
       FROM enrollments e
       LEFT JOIN attendance a ON a.enrollment_id = e.id
       WHERE e.session_id = $1 AND e.learner_id = $2
       FOR UPDATE OF e`,
      [sessionId, learnerId]
    );

    const enrollment = enRes.rows[0];
    if (!enrollment || enrollment.status !== 'active') {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'NOT_ENROLLED',
        message: 'No active enrollment found for this session.',
      };
    }

    if (enrollment.attendance_status === 'attended') {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'ATTENDED',
        message: 'You have already attended this session and cannot cancel your enrollment.',
      };
    }

    // FR-10: Refuse cancellation if the session has already started (DB-side comparison)
    if (session.has_started) {
      await client.query('ROLLBACK');
      return {
        success: false,
        reason: 'SESSION_STARTED',
        message: 'This session has already started. Cancellation is no longer possible.',
      };
    }

    // Refund a paid booking in the same transaction, so it can never be refunded twice
    const paid = await client.query<{ amount: string; suspended: boolean }>(
      `SELECT c.price_try AS amount, (s.suspended_at IS NOT NULL) AS suspended
       FROM enrollments e JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
       WHERE e.id = $1 AND e.paid_at IS NOT NULL AND c.price_try > 0`,
      [enrollment.id]
    );
    if (paid.rows[0]) {
      const money = splitRefund(Number(paid.rows[0].amount), paid.rows[0].suspended);
      await client.query('INSERT INTO refunds (enrollment_id, amount_try, fee_try, method) VALUES ($1, $2, $3, $4)', [
        enrollment.id, money.refund, money.fee, refundTo,
      ]);
      if (refundTo === 'wallet') {
        await client.query('UPDATE users SET wallet_try = wallet_try + $2 WHERE id = $1', [learnerId, money.refund]);
      }
    }

    await client.query(
      `UPDATE enrollments
       SET status = 'cancelled', cancelled_at = NOW(), paid_at = NULL, payment_due_at = NULL
       WHERE id = $1 AND status = 'active'`,
      [enrollment.id]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listLearnerEnrollments(learnerId: string): Promise<LearnerEnrollmentItem[]> {
  const sql = `
    SELECT 
      e.id AS enrollment_id,
      e.session_id,
      c.title AS course_title,
      c.description AS course_description,
      c.image_url AS course_image_url,
      u.name AS trainer_name,
      s.room,
      s.delivery_mode,
      s.meeting_url,
      s.starts_at,
      s.ends_at,
      s.capacity,
      (s.capacity - COALESCE(e_count.active_count, 0))::int AS remaining_seats,
      e.status,
      e.enrolled_at,
      e.cancelled_at,
      e.checkin_code,
      e.booking_state,
      (e.status = 'active' AND e.payment_due_at IS NOT NULL AND e.paid_at IS NULL) AS payment_pending,
      e.payment_due_at,
      -- BR-08: resource_url is NULL when enrollment is not active
      CASE WHEN e.status = 'active' THEN s.resource_url END AS resource_url,
      (e.status = 'active' AND s.resource_url IS NOT NULL) AS can_view_resource,
      a.status AS attendance_status,
      a.method AS attendance_method,
      a.marked_at AS attendance_marked_at,
      (comp.id IS NOT NULL) AS completed
    FROM enrollments e
    JOIN sessions s ON s.id = e.session_id
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    LEFT JOIN (
      SELECT session_id, COUNT(*) AS active_count
      FROM enrollments
      WHERE status = 'active'
        AND session_id IN (
          SELECT session_id FROM enrollments WHERE learner_id = $1
        )
      GROUP BY session_id
    ) e_count ON e_count.session_id = s.id
    LEFT JOIN attendance a ON a.enrollment_id = e.id
    LEFT JOIN completions comp ON comp.enrollment_id = e.id
    WHERE e.learner_id = $1
    ORDER BY
      -- Upcoming first (soonest), past last (most recent first)
      CASE WHEN s.starts_at > NOW() THEN 0 ELSE 1 END ASC,
      CASE WHEN s.starts_at > NOW() THEN s.starts_at END ASC,
      CASE WHEN s.starts_at <= NOW() THEN s.starts_at END DESC
  `;

  const result = await query<LearnerEnrollmentItem>(sql, [learnerId]);
  return result.rows.map((row) => {
    // An unpaid reservation holds the seat but unlocks nothing yet
    const r = row.payment_pending
      ? { ...row, resource_url: null, meeting_url: null, checkin_code: '', can_view_resource: false }
      : row;
    return {
    ...r,
    course_image_url: r.course_image_url || DEFAULT_COURSE_IMAGE,
    resource_url_is_safe: isSafeHttpUrl(r.resource_url),
    meeting_url_is_safe: isSafeHttpUrl(r.meeting_url),
    // My Sessions is learner-only: the join link is visible only for an active enrollment.
    can_view_meeting_link: r.status === 'active' && !r.payment_pending,
  };
  });
}
