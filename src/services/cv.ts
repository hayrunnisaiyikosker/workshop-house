import { query } from '../db/pool.js';

export const MAX_CV_BYTES = 3 * 1024 * 1024;

/** Checks the file's own header, not the name or type the browser sent. */
export const isPdf = (data: Buffer) => data.subarray(0, 5).toString('latin1') === '%PDF-';

export async function saveCv(userId: string, data: Buffer | null): Promise<void> {
  await query('UPDATE users SET cv_data = $2 WHERE id = $1', [userId, data]);
}

export async function getCv(userId: string): Promise<Buffer | null> {
  const res = await query<{ cv_data: Buffer | null }>('SELECT cv_data FROM users WHERE id = $1', [userId]);
  return res.rows[0]?.cv_data ?? null;
}
