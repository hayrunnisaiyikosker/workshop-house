import { getClient, query } from '../db/pool.js';
import type { PaymentProvider } from './payment-provider.js';

export interface Booking {
  id: string;
  session_id: string;
  title: string;
  starts_at: Date;
  ends_at: Date;
  room: string;
  delivery_mode: string;
  price_try: string;
  capacity: number;
  seats_left: number;
  booking_state: string;
  payment_status: string;
  payment_due_at: Date | null;
}

/** Returns a booking only to the learner who owns it. */
export async function getBooking(enrollmentId: string, learnerId: string): Promise<Booking | null> {
  const res = await query<Booking>(
    `SELECT e.id, s.id AS session_id, c.title, s.starts_at, s.ends_at, s.room, s.delivery_mode,
            c.price_try, s.capacity, e.booking_state, e.payment_status, e.payment_due_at,
            (s.capacity - (SELECT COUNT(*) FROM enrollments x
                           WHERE x.session_id = s.id AND x.status = 'active'))::int AS seats_left
     FROM enrollments e JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
     WHERE e.id::text = $1 AND e.learner_id = $2`,
    [enrollmentId, learnerId]
  );
  return res.rows[0] ?? null;
}

const PAYABLE = `e.status = 'active' AND e.paid_at IS NULL AND e.payment_due_at > NOW()
  AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = e.session_id AND s.suspended_at IS NOT NULL)`;

/** Starts, or resumes, a checkout. Returns null when the booking cannot be paid. */
export async function startCheckout(
  enrollmentId: string,
  learnerId: string,
  provider: PaymentProvider
): Promise<string | null> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const found = await client.query<{ price_try: string }>(
      `SELECT c.price_try FROM enrollments e
       JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
       WHERE e.id::text = $1 AND e.learner_id = $2 AND ${PAYABLE}
       FOR UPDATE OF e`,
      [enrollmentId, learnerId]
    );
    if (found.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    // An open payment for an outdated price can no longer be used
    await client.query(
      `UPDATE payments SET status = 'failed', completed_at = NOW()
       WHERE enrollment_id::text = $1 AND status = 'pending' AND amount_try <> $2`,
      [enrollmentId, found.rows[0]!.price_try]
    );
    // A second click reuses the open payment instead of creating another
    const open = await client.query<{ reference: string }>(
      `SELECT reference FROM payments WHERE enrollment_id::text = $1 AND provider = $2 AND status = 'pending'`,
      [enrollmentId, provider.name]
    );
    let url: string;
    if (open.rows[0]) {
      url = `/payments/${provider.name}/${open.rows[0].reference}`;
    } else {
      const checkout = provider.start();
      url = checkout.redirectUrl;
      await client.query(
        'INSERT INTO payments (enrollment_id, provider, reference, amount_try) VALUES ($1, $2, $3, $4)',
        [enrollmentId, provider.name, checkout.reference, found.rows[0]!.price_try]
      );
    }
    await client.query(`UPDATE enrollments SET payment_status = 'processing' WHERE id::text = $1`, [enrollmentId]);
    await client.query('COMMIT');
    return url;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getPendingPayment(reference: string, learnerId: string) {
  const res = await query<{ reference: string; amount_try: string; enrollment_id: string }>(
    `SELECT p.reference, p.amount_try, p.enrollment_id FROM payments p
     JOIN enrollments e ON e.id = p.enrollment_id
     WHERE p.reference = $1 AND e.learner_id = $2 AND p.status = 'pending'`,
    [reference, learnerId]
  );
  return res.rows[0] ?? null;
}

export type PaymentOutcome = 'paid' | 'failed' | 'too_late' | 'ignored';

/** Applies a verified provider result exactly once, however often it is delivered. */
export async function completePayment(reference: string, succeeded: boolean): Promise<PaymentOutcome> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const pay = await client.query<{ id: string; enrollment_id: string }>(
      `SELECT id, enrollment_id FROM payments WHERE reference = $1 AND status = 'pending' FOR UPDATE`,
      [reference]
    );
    const row = pay.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return 'ignored';
    }
    let outcome: PaymentOutcome = 'failed';
    if (succeeded) {
      const done = await client.query(
        `UPDATE enrollments e SET paid_at = NOW() WHERE e.id = $1 AND ${PAYABLE}`,
        [row.enrollment_id]
      );
      outcome = done.rowCount ? 'paid' : 'too_late';
    } else {
      await client.query(
        `UPDATE enrollments SET payment_status = 'failed' WHERE id = $1 AND status = 'active' AND paid_at IS NULL`,
        [row.enrollment_id]
      );
    }
    await client.query('UPDATE payments SET status = $2, completed_at = NOW() WHERE id = $1', [
      row.id,
      outcome === 'paid' ? 'succeeded' : 'failed',
    ]);
    await client.query('COMMIT');
    return outcome;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export interface Notification {
  id: string;
  kind: string;
  created_at: Date;
  read_at: Date | null;
  title: string;
  enrollment_id: string;
  session_id: string;
  body: string | null;
}

export async function listNotifications(userId: string) {
  const res = await query<Notification>(
    `SELECT n.id, n.kind, n.created_at, n.read_at, n.enrollment_id, n.body, s.id AS session_id, c.title
     FROM notifications n
     JOIN enrollments e ON e.id = n.enrollment_id
     JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
     WHERE n.user_id = $1 ORDER BY n.created_at DESC, n.id DESC LIMIT 100`,
    [userId]
  );
  return res.rows;
}

export async function markNotificationsRead(userId: string, id?: string) {
  await query(
    `UPDATE notifications SET read_at = NOW()
     WHERE user_id = $1 AND read_at IS NULL AND ($2::text IS NULL OR id::text = $2)`,
    [userId, id ?? null]
  );
}

export async function countUnread(userId: string): Promise<number> {
  const res = await query<{ n: number }>(
    'SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
    [userId]
  );
  return res.rows[0]?.n ?? 0;
}

export type VerifyResult =
  | 'confirmed' | 'not_found' | 'expired' | 'cancelled' | 'pending' | 'used' | 'other_session' | 'ended';

/** Read-only: looks only at the signed-in learner's bookings and never records attendance. */
export async function verifyBooking(learnerId: string, code: string, sessionId: string) {
  const res = await query<{ session_id: string; title: string; starts_at: Date; room: string; delivery_mode: string; booking_state: string; attended: boolean; ended: boolean }>(
    `SELECT s.id AS session_id, c.title, s.starts_at, s.room, s.delivery_mode, e.booking_state,
            COALESCE(a.status = 'attended', FALSE) AS attended, (s.ends_at < NOW()) AS ended
     FROM enrollments e JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
     LEFT JOIN attendance a ON a.enrollment_id = e.id
     WHERE e.learner_id = $1 AND UPPER(e.checkin_code) = $2`,
    [learnerId, code.trim().toUpperCase()]
  );
  const booking = res.rows[0];
  let result: VerifyResult = 'confirmed';
  if (!booking) result = 'not_found';
  else if (sessionId && booking.session_id !== sessionId) result = 'other_session';
  else if (booking.booking_state === 'expired') result = 'expired';
  else if (booking.booking_state === 'cancelled') result = 'cancelled';
  else if (booking.booking_state !== 'confirmed') result = 'pending';
  else if (booking.attended) result = 'used';
  else if (booking.ended) result = 'ended';
  return { result, booking: result === 'not_found' || result === 'other_session' ? null : booking };
}
