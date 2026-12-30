import { z } from 'zod';
import { COMMON_PASSWORD_MESSAGE, isCommonPassword } from './password.js';

export const ACCESS_OPTIONS = [
  'Step-free or wheelchair access',
  'Accessible seating',
  'Help with workshop equipment',
  'Communication accommodations',
] as const;

const name = z.string().trim().min(2, 'Please enter your full name').max(100, 'Name is too long')
  .regex(/^[\p{L}\p{M} .'’-]+$/u, 'Please use letters, spaces, apostrophes, dots or hyphens');

export const registerSchema = z
  .object({
    name,
    email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(254),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long')
      .refine((p) => !isCommonPassword(p), COMMON_PASSWORD_MESSAGE),
    confirm_password: z.string(),
  })
  .refine((v) => v.password === v.confirm_password, {
    path: ['confirm_password'],
    message: 'Passwords do not match',
  });

export const profileSchema = z.object({
  name,
  // A single ticked checkbox arrives as a string, several as an array
  access_needs: z.preprocess(
    (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]),
    z.array(z.enum(ACCESS_OPTIONS))
  ),
  access_note: z.string().trim().max(500, 'Please keep this under 500 characters').default(''),
});
