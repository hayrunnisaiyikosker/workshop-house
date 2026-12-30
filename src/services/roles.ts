import { getClient, query } from '../db/pool.js';
import type { UserRole } from './auth.js';

export const ALL_ROLES: UserRole[] = ['learner', 'trainer', 'coordinator'];

export async function getRoles(userId: string): Promise<UserRole[]> {
  const res = await query<{ role: UserRole }>('SELECT role FROM user_roles WHERE user_id = $1', [userId]);
  const held = new Set(res.rows.map((r) => r.role));
  return ALL_ROLES.filter((r) => held.has(r));
}

/** Replaces a user's roles. Returns an error message, or null on success. */
export async function setRoles(actorId: string, userId: string, roles: UserRole[]): Promise<string | null> {
  if (roles.length === 0) return 'A user needs at least one role.';
  const current = await getRoles(userId);
  if (current.length === 0) return 'User not found.';
  if (actorId === userId && !roles.includes('coordinator')) return 'You cannot remove your own coordinator role.';
  if (current.includes('trainer') && !roles.includes('trainer')) {
    const busy = await query('SELECT 1 FROM sessions WHERE trainer_id = $1 AND ends_at > NOW() LIMIT 1', [userId]);
    if (busy.rows.length > 0) return 'Reassign this trainer’s upcoming sessions first.';
  }
  if (current.includes('learner') && !roles.includes('learner')) {
    const busy = await query(
      `SELECT 1 FROM enrollments e JOIN sessions s ON s.id = e.session_id
       WHERE e.learner_id = $1 AND e.status = 'active' AND s.ends_at > NOW() LIMIT 1`,
      [userId]
    );
    if (busy.rows.length > 0) return 'This learner still has upcoming bookings.';
  }
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);
    for (const role of roles) {
      await client.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [userId, role]);
    }
    // Keep the default sign-in role valid
    await client.query('UPDATE users SET role = $2 WHERE id = $1 AND NOT (role = ANY($3::text[]))', [
      userId,
      roles[0],
      roles,
    ]);
    await client.query('COMMIT');
    return null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Adds the learner role to the given account. Nothing else can be self-granted. */
export async function activateLearner(userId: string): Promise<void> {
  await query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'learner') ON CONFLICT DO NOTHING", [userId]);
}
