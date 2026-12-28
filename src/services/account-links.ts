import crypto from 'node:crypto';
import argon2 from 'argon2';
import { query } from '../db/pool.js';

const digest = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** Returns a single-use path, valid for 72 hours. Only the hash is stored. */
export async function createAccountLink(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  await query('DELETE FROM account_tokens WHERE user_id = $1', [userId]);
  await query(
    "INSERT INTO account_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '72 hours')",
    [digest(token), userId]
  );
  return `/auth/set-password/${token}`;
}

export async function findLink(token: string) {
  const res = await query<{ email: string }>(
    `SELECT u.email FROM account_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > NOW()`,
    [digest(token)]
  );
  return res.rows[0] ?? null;
}

export async function setPasswordFromLink(token: string, password: string): Promise<boolean> {
  const used = await query<{ user_id: string }>(
    `UPDATE account_tokens SET used_at = NOW()
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW() RETURNING user_id`,
    [digest(token)]
  );
  const userId = used.rows[0]?.user_id;
  if (!userId) return false;
  await query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, await argon2.hash(password)]);
  // Sign out every existing session of this account
  await query("DELETE FROM session WHERE sess->>'userId' = $1", [userId]);
  return true;
}

/** Creates an account that nobody can sign in to until its link is used. */
export async function createInvitedUser(name: string, email: string, role: 'trainer' | 'coordinator'): Promise<string | null> {
  const exists = await query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (exists.rows.length > 0) return null;
  const hash = await argon2.hash(crypto.randomBytes(32).toString('hex'));
  const res = await query<{ id: string }>(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email.toLowerCase(), hash, role]
  );
  return res.rows[0]!.id;
}
