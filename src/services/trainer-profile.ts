import { query } from '../db/pool.js';
import type { z } from 'zod';
import type { trainerProfileSchema } from '../validation/trainer.js';

export interface TrainerDetails {
  headline: string | null;
  bio: string | null;
  skills: string[] | null;
  experience: string | null;
  education: string | null;
  qualifications: string | null;
  portfolio_url: string | null;
  cv_url: string | null;
  show_email: boolean;
}

export async function getTrainerDetails(id: string): Promise<TrainerDetails | null> {
  const res = await query<TrainerDetails>(
    `SELECT headline, bio, skills, experience, education, qualifications, portfolio_url, cv_url, show_email
     FROM users WHERE id = $1`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function saveTrainerDetails(id: string, d: z.infer<typeof trainerProfileSchema>) {
  const skills = d.skills.split(',').map((s) => s.trim()).filter(Boolean);
  await query(
    `UPDATE users SET headline = $2, bio = $3, skills = $4, experience = $5, education = $6,
       qualifications = $7, portfolio_url = $8, cv_url = $9, show_email = $10
     WHERE id = $1 AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = $1 AND role = 'trainer')`,
    [id, d.headline || null, d.bio || null, skills, d.experience || null, d.education || null,
     d.qualifications || null, d.portfolio_url || null, d.cv_url || null, d.show_email]
  );
}
