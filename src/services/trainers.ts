import { query } from '../db/pool.js';

export async function listTrainerOverview() {
  const res = await query<{ id: string; name: string; email: string; headline: string | null; bio: string | null; skills: string[] | null; availability_note: string | null; has_photo: boolean; has_cv: boolean; conducted: number; upcoming: number }>(
    `SELECT u.id, u.name, u.email, u.headline, u.bio, u.skills, u.availability_note,
       (u.photo_data IS NOT NULL) AS has_photo, (u.cv_data IS NOT NULL) AS has_cv,
       COUNT(s.id) FILTER (WHERE s.ends_at < NOW() AND s.suspended_at IS NULL)::int AS conducted,
       COUNT(s.id) FILTER (WHERE s.ends_at >= NOW() AND s.suspended_at IS NULL)::int AS upcoming
     FROM users u
     JOIN user_roles r ON r.user_id = u.id AND r.role = 'trainer'
     LEFT JOIN sessions s ON s.trainer_id = u.id
     GROUP BY u.id ORDER BY u.name`
  );
  return res.rows;
}

export async function updateTrainer(
  id: string,
  d: { name: string; bio: string; skills: string; availability_note: string }
) {
  await query(
    `UPDATE users SET name = $2, bio = $3, skills = $4, availability_note = $5
     WHERE id = $1 AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = $1 AND role = 'trainer')`,
    [id, d.name, d.bio || null, d.skills.split(',').map((s) => s.trim()).filter(Boolean), d.availability_note || null]
  );
}
