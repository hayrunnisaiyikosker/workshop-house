import { query } from '../db/pool.js';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** Only real JPEG, PNG or WebP bytes are accepted, whatever the file is called. */
export function photoType(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

export async function savePhoto(userId: string, data: Buffer, mime: string) {
  await query('UPDATE users SET photo_data = $2, photo_mime = $3 WHERE id = $1', [userId, data, mime]);
}

export async function removePhoto(userId: string) {
  await query('UPDATE users SET photo_data = NULL, photo_mime = NULL WHERE id = $1', [userId]);
}

/** Trainer photos are public; anyone else’s is for its owner and coordinators. */
export async function getPhoto(userId: string, viewer?: { id: string; role: string }) {
  const res = await query<{ photo_data: Buffer; photo_mime: string; is_trainer: boolean }>(
    `SELECT photo_data, photo_mime,
       EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'trainer') AS is_trainer
     FROM users u WHERE u.id::text = $1 AND photo_data IS NOT NULL`,
    [userId]
  );
  const row = res.rows[0];
  if (!row || !(row.is_trainer || viewer?.id === userId || viewer?.role === 'coordinator')) return null;
  return row;
}

export async function hasPhoto(userId: string): Promise<boolean> {
  const res = await query('SELECT 1 FROM users WHERE id = $1 AND photo_data IS NOT NULL', [userId]);
  return res.rows.length > 0;
}
