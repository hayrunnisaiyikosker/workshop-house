import { query } from '../db/pool.js';

export const HOLD_HOURS = Number(process.env['HOLD_HOURS']) || 24;

/** Frees the seat of every unpaid reservation whose deadline has passed. */
export async function releaseExpiredHolds(): Promise<void> {
  // If a session was moved earlier, its holds end no later than the new start
  await query(
    `UPDATE enrollments e SET payment_due_at = s.starts_at FROM sessions s
     WHERE s.id = e.session_id AND e.status = 'active' AND e.paid_at IS NULL AND e.payment_due_at > s.starts_at`
  );
  // A reminder for confirmed bookings starting within a day
  await query(
    `INSERT INTO notifications (user_id, enrollment_id, kind, dedupe)
     SELECT e.learner_id, e.id, 'upcoming', s.starts_at::text FROM enrollments e
     JOIN sessions s ON s.id = e.session_id
     WHERE e.status = 'active' AND e.booking_state = 'confirmed' AND s.suspended_at IS NULL
       AND s.starts_at BETWEEN NOW() AND NOW() + INTERVAL '24 hours'
     ON CONFLICT DO NOTHING`
  );
  // One reminder per hold, four hours before it ends
  await query(
    `INSERT INTO notifications (user_id, enrollment_id, kind, dedupe)
     SELECT learner_id, id, 'expiring', payment_due_at::text FROM enrollments
     WHERE status = 'active' AND paid_at IS NULL
       AND payment_due_at BETWEEN NOW() AND NOW() + INTERVAL '4 hours'
     ON CONFLICT DO NOTHING`
  );
  await query(
    `UPDATE enrollments e SET status = 'cancelled', cancelled_at = NOW()
     WHERE e.status = 'active' AND e.paid_at IS NULL AND e.payment_due_at < NOW()
       AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.enrollment_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = e.session_id AND s.suspended_at IS NOT NULL)`
  );
}

export async function setCoursePrice(courseId: string, price: number): Promise<void> {
  await query('UPDATE courses SET price_try = $2 WHERE id = $1', [courseId, price]);
}

export async function getCoursePrice(courseId: string): Promise<number> {
  const res = await query<{ price_try: string }>('SELECT price_try FROM courses WHERE id = $1', [courseId]);
  return Number(res.rows[0]?.price_try ?? 0);
}

export async function getSessionPrices(): Promise<Map<string, number>> {
  const res = await query<{ id: string; price_try: string }>(
    'SELECT s.id, c.price_try FROM sessions s JOIN courses c ON c.id = s.course_id'
  );
  return new Map(res.rows.map((r) => [r.id, Number(r.price_try)]));
}

export async function getPaymentState(enrollmentId: string) {
  const res = await query<{ pending: boolean; expired: boolean; due: Date | null }>(
    `SELECT (status = 'active' AND payment_due_at IS NOT NULL AND paid_at IS NULL) AS pending,
            (status = 'cancelled' AND paid_at IS NULL AND payment_due_at <= cancelled_at) AS expired,
            payment_due_at AS due
     FROM enrollments WHERE id = $1`,
    [enrollmentId]
  );
  return res.rows[0] ?? { pending: false, expired: false, due: null };
}

export async function markPaid(enrollmentId: string): Promise<boolean> {
  const res = await query(
    `UPDATE enrollments SET paid_at = NOW()
     WHERE id = $1 AND status = 'active' AND paid_at IS NULL
       AND (payment_due_at IS NULL OR payment_due_at > NOW())`,
    [enrollmentId]
  );
  return (res.rowCount ?? 0) > 0;
}
