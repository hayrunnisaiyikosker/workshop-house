import { z } from 'zod';

// Browsers do not submit unchecked checkboxes, so a missing field means false.
// Only the values a checkbox can really send are accepted; anything else is rejected.
const checkbox = z
  .union([z.boolean(), z.enum(['true', 'false', 'on'])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === 'on');

export const preferencesSchema = z.object({
  text_scale: z.enum(['100', '125', '150'], {
    errorMap: () => ({ message: 'Text scale must be 100%, 125%, or 150%' }),
  }),
  high_contrast: checkbox,
  reduced_motion: checkbox,
  shortcuts_enabled: checkbox,
});

export type PreferencesInput = z.infer<typeof preferencesSchema>;