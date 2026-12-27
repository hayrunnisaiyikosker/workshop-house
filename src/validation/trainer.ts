import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max, `Please keep this under ${max} characters`).default('');
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Links must start with https://')
  .default('');

export const trainerProfileSchema = z.object({
  headline: text(120),
  bio: text(1000),
  skills: text(300),
  experience: text(3000),
  education: text(1500),
  qualifications: text(1500),
  portfolio_url: link,
  cv_url: link,
  show_email: z.preprocess((v) => v === 'on', z.boolean()),
});
