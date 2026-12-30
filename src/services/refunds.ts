import { getClient, query } from '../db/pool.js';

export const FEE_RATE = 0.05;
export type RefundMethod = 'card' | 'wallet';

/** Works in kurus so rounding never loses or invents money. */
export function splitRefund(paid: number, waiveFee = false) {
  const total = Math.round(paid * 100);
  const fee = waiveFee ? 0 : Math.round(total * FEE_RATE);
  return { paid: total / 100, fee: fee / 100, refund: (total - fee) / 100 };
}

/** What cancelling would give back, or null when this booking cannot be cancelled. */
export async function getCancelQuote(sessionId: string, learnerId: string) {
  const res = await query<{ title: string; paid: boolean; amount: string; suspended: boolean }>(
    `SELECT c.title, (e.paid_at IS NOT NULL) AS paid, c.price_try AS amount, (s.suspended_at IS NOT NULL) AS suspended
     FROM enrollments e JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
     LEFT JOIN attendance a ON a.enrollment_id = e.id
     WHERE s.id = $1 AND e.learner_id = $2 AND e.status = 'active' AND s.starts_at > NOW()
       AND a.status IS DISTINCT FROM 'attended'`,
    [sessionId, learnerId]
  );
  const row = res.rows[0];
  if (!row) return null;
  const money = row.paid && Number(row.amount) > 0 ? splitRefund(Number(row.amount), row.suspended) : null;
  return { title: row.title, money };
}

export async function getWallet(userId: string): Promise<number> {
  const res = await query<{ wallet_try: string }>('SELECT wallet_try FROM users WHERE id = $1', [userId]);
  return Number(res.rows[0]?.wallet_try ?? 0);
}

/** Pays a held booking entirely from the balance. Returns false if it cannot. */
export async function payWithWallet(enrollmentId: string, learnerId: string): Promise<boolean> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const done = await client.query(
      `WITH due AS (
         SELECT e.id, c.price_try AS price FROM enrollments e
         JOIN sessions s ON s.id = e.session_id JOIN courses c ON c.id = s.course_id
         WHERE e.id::text = $1 AND e.learner_id = $2 AND e.status = 'active' AND e.paid_at IS NULL
           AND e.payment_due_at > NOW() AND s.suspended_at IS NULL
         FOR UPDATE OF e
       ), charged AS (
         UPDATE users u SET wallet_try = u.wallet_try - due.price FROM due
         WHERE u.id = $2 AND u.wallet_try >= due.price RETURNING due.id
       )
       UPDATE enrollments SET paid_at = NOW() WHERE id IN (SELECT id FROM charged)`,
      [enrollmentId, learnerId]
    );
    await client.query('COMMIT');
    return (done.rowCount ?? 0) > 0;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
