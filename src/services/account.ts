import argon2 from 'argon2';
import { query } from '../db/pool.js';

/** Creates a learner account. Returns null if the email is already in use. */
export async function registerLearner(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ id: string; name: string } | null> {
  const existing = await query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)', [input.email]);
  if (existing.rows.length > 0) return null;
  const hash = await argon2.hash(input.password);
  try {
    // Role is fixed here and never read from the request
    const res = await query<{ id: string; name: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'learner') RETURNING id, name`,
      [input.name, input.email, hash]
    );
    return res.rows[0] ?? null;
  } catch (err) {
    if ((err as { code?: string }).code === '23505') return null;
    throw err;
  }
}

export interface LearnerProfile {
  name: string;
  email: string;
  access_needs: string[];
  access_note: string | null;
}

export async function getProfile(userId: string): Promise<LearnerProfile> {
  const res = await query<LearnerProfile>(
    'SELECT name, email, access_needs, access_note FROM users WHERE id = $1',
    [userId]
  );
  return res.rows[0]!;
}

export async function updateProfile(
  userId: string,
  data: { name: string; access_needs: string[]; access_note: string }
): Promise<void> {
  await query('UPDATE users SET name = $2, access_needs = $3, access_note = $4 WHERE id = $1', [
    userId,
    data.name,
    data.access_needs,
    data.access_note || null,
  ]);
}
