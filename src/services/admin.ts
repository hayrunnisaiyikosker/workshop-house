import { query } from '../db/pool.js';
import { HOLD_HOURS } from './payments.js';

export async function audit(actorId: string, action: string, target = ''): Promise<void> {
  await query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1, $2, $3)', [actorId, action, target]);
}

export async function getSuspension(sessionId: string) {
  const res = await query<{ suspended_at: Date; suspend_reason: string | null }>(
    'SELECT suspended_at, suspend_reason FROM sessions WHERE id = $1 AND suspended_at IS NOT NULL',
    [sessionId]
  );
  return res.rows[0] ?? null;
}

export async function suspendSession(sessionId: string, reason: string): Promise<boolean> {
  const res = await query(
    `UPDATE sessions SET suspended_at = NOW(), suspend_reason = $2
     WHERE id = $1 AND suspended_at IS NULL AND ends_at > NOW()`,
    [sessionId, reason || null]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function reactivateSession(sessionId: string): Promise<boolean> {
  const res = await query(
    'UPDATE sessions SET suspended_at = NULL, suspend_reason = NULL WHERE id = $1 AND suspended_at IS NOT NULL',
    [sessionId]
  );
  if ((res.rowCount ?? 0) === 0) return false;
  // Unpaid learners get a fresh payment window
  await query(
    `UPDATE enrollments e
     SET payment_due_at = LEAST(NOW() + make_interval(hours => $2::int), s.starts_at)
     FROM sessions s
     WHERE s.id = e.session_id AND s.id = $1 AND e.status = 'active'
       AND e.paid_at IS NULL AND e.payment_due_at IS NOT NULL`,
    [sessionId, HOLD_HOURS]
  );
  return true;
}

/** Number of enrollment rows, cancelled ones included, so history is never deleted. */
export async function countEnrollments(sessionId: string): Promise<number> {
  const res = await query<{ n: number }>('SELECT COUNT(*)::int AS n FROM enrollments WHERE session_id = $1', [sessionId]);
  return res.rows[0]?.n ?? 0;
}

export async function getSessionAdminInfo() {
  const res = await query<{ id: string; price_try: string; delivery_mode: string; suspended_at: Date | null; suspend_reason: string | null; ended: boolean }>(
    `SELECT s.id, c.price_try, s.delivery_mode, s.suspended_at, s.suspend_reason, (s.ends_at < NOW()) AS ended
     FROM sessions s JOIN courses c ON c.id = s.course_id`
  );
  return new Map(res.rows.map((r) => [r.id, { ...r, price: Number(r.price_try) }]));
}

export async function getOverview() {
  const counts = await query<Record<string, number>>(`
    SELECT
      (SELECT COUNT(*) FROM user_roles WHERE role = 'learner')::int AS learners,
      (SELECT COUNT(*) FROM user_roles WHERE role = 'trainer')::int AS trainers,
      (SELECT COUNT(*) FROM courses)::int AS courses,
      (SELECT COUNT(*) FROM sessions)::int AS sessions,
      (SELECT COUNT(*) FROM sessions WHERE starts_at > NOW() AND suspended_at IS NULL)::int AS upcoming,
      (SELECT COUNT(*) FROM sessions WHERE NOW() BETWEEN starts_at AND ends_at AND suspended_at IS NULL)::int AS running,
      (SELECT COUNT(*) FROM sessions WHERE suspended_at IS NOT NULL)::int AS suspended,
      (SELECT COUNT(*) FROM enrollments WHERE status = 'active')::int AS enrolled,
      (SELECT COUNT(*) FROM enrollments WHERE status = 'cancelled')::int AS cancelled,
      (SELECT COUNT(*) FROM attendance WHERE status = 'attended')::int AS attended,
      (SELECT COUNT(*) FROM attendance WHERE status = 'absent')::int AS absent,
      (SELECT COUNT(*) FROM completions)::int AS completed
  `);

  // Next 14 days, flagging a shared trainer or room at overlapping times
  const calendar = await query<{ id: string; title: string; starts_at: Date; ends_at: Date; trainer: string; room: string; delivery_mode: string; suspended: boolean; conflict: boolean }>(`
    SELECT s.id, c.title, s.starts_at, s.ends_at, u.name AS trainer, s.room, s.delivery_mode,
      (s.suspended_at IS NOT NULL) AS suspended,
      (s.suspended_at IS NULL AND EXISTS (
        SELECT 1 FROM sessions o
        WHERE o.id <> s.id AND o.suspended_at IS NULL
          AND o.starts_at < s.ends_at AND o.ends_at > s.starts_at
          AND (o.trainer_id = s.trainer_id
               OR (s.delivery_mode = 'in_person' AND o.delivery_mode = 'in_person' AND LOWER(o.room) = LOWER(s.room)))
      )) AS conflict
    FROM sessions s
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    WHERE s.ends_at > NOW() AND s.starts_at < NOW() + INTERVAL '14 days'
    ORDER BY s.starts_at`);

  return { counts: counts.rows[0]!, calendar: calendar.rows };
}

export async function listAllEnrollments(filters: { q: string; status: string; session: string }) {
  const res = await query(
    `SELECT e.id, u.name AS learner_name, u.email AS learner_email, c.title, s.id AS session_id,
            s.starts_at, s.capacity, e.enrolled_at, e.status, a.status AS attendance,
            (e.status = 'active' AND e.payment_due_at IS NOT NULL AND e.paid_at IS NULL) AS payment_pending,
            (s.capacity - (SELECT COUNT(*) FROM enrollments x WHERE x.session_id = s.id AND x.status = 'active'))::int AS seats_left
     FROM enrollments e
     JOIN users u ON u.id = e.learner_id
     JOIN sessions s ON s.id = e.session_id
     JOIN courses c ON c.id = s.course_id
     LEFT JOIN attendance a ON a.enrollment_id = e.id
     WHERE ($1 = '' OR u.name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%' OR c.title ILIKE '%' || $1 || '%')
       AND ($2 = '' OR e.status = $2)
       AND ($3 = '' OR s.id::text = $3)
     ORDER BY e.enrolled_at DESC
     LIMIT 200`,
    [filters.q, filters.status, filters.session]
  );
  return res.rows;
}

export async function listUsers(q = '') {
  const res = await query<{ id: string; name: string; email: string; roles: string[]; created_at: Date; blocked_at: Date | null; google: boolean }>(
    `SELECT u.id, u.name, u.email, u.created_at, u.blocked_at, (u.google_sub IS NOT NULL) AS google, array_agg(r.role) AS roles
     FROM users u JOIN user_roles r ON r.user_id = u.id
     WHERE $1 = '' OR u.name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%'
     GROUP BY u.id ORDER BY u.name`,
    [q]
  );
  return res.rows;
}

/** Blocks or unblocks an account. Blocking also ends its open sessions. */
export async function setBlocked(userId: string, blocked: boolean): Promise<boolean> {
  const res = await query(
    'UPDATE users SET blocked_at = CASE WHEN $2::boolean THEN NOW() END WHERE id = $1',
    [userId, blocked]
  );
  if (blocked) await query("DELETE FROM session WHERE sess->>'userId' = $1", [userId]);
  return (res.rowCount ?? 0) > 0;
}
