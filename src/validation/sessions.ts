import { z } from 'zod';

// Shared by the coordinator session form and the trainer resource form.
const resourceUrlField = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .pipe(
    z
      .string()
      .url('Enter a full link starting with https://')
      .refine(
        (val) => {
          try {
            const url = new URL(val);
            return url.protocol === 'http:' || url.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'The link must start with http:// or https://' }
      )
      .refine((val) => val.length <= 2048, {
        message: 'The link cannot be longer than 2048 characters',
      })
      .optional()
  );

// Meeting link (online sessions only): http/https, max 2048 chars.
const meetingUrlField = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .pipe(
    z
      .string()
      .url('Enter a full link starting with https://')
      .refine(
        (val) => {
          try {
            const u = new URL(val);
            return u.protocol === 'http:' || u.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: 'Enter a full link starting with https://' }
      )
      .refine((val) => val.length <= 2048, {
        message: 'Meeting link must not exceed 2048 characters',
      })
      .optional()
  );

// The form sends a date and a 24-hour time separately; join them into "YYYY-MM-DDTHH:mm"
function joinDateAndTime(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body;
  const data = { ...(body as Record<string, unknown>) };
  for (const key of ['starts', 'ends']) {
    const date = data[`${key}_date`];
    const hour = data[`${key}_hour`];
    const minute = data[`${key}_minute`];
    const time = hour !== undefined || minute !== undefined ? hour && minute && `${String(hour)}:${String(minute)}` : data[`${key}_time`];
    if (date !== undefined || time !== undefined) {
      data[`${key}_at`] = date && time ? `${String(date)}T${String(time)}` : '';
    }
  }
  return data;
}

const sessionFields = z
  .object({
    course_id: z.string().uuid('Please select a valid course'),
    trainer_id: z.string().uuid('Please select a valid trainer'),
    starts_at: z.string().min(1, 'Start date and time is required'),
    ends_at: z.string().min(1, 'End date and time is required'),
    delivery_mode: z.enum(['in_person', 'online']).default('in_person'),
    room: z.string().trim().max(100, 'Room cannot exceed 100 characters').optional(),
    capacity: z.coerce
      .number({ message: 'Capacity must be a valid number' })
      .int('Capacity must be an integer')
      .positive('Capacity must be greater than 0'),
    resource_url: resourceUrlField,
    meeting_url: meetingUrlField,
  })
  .refine(
    (data) => {
      const start = new Date(data.starts_at);
      const end = new Date(data.ends_at);
      return !isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start;
    },
    {
      message: 'End date and time must be after the start date and time',
      path: ['ends_at'],
    }
  )
  .refine(
    (data) => {
      // Room is required for in-person sessions, optional for online.
      if (data.delivery_mode === 'in_person' && !data.room) return false;
      return true;
    },
    { message: 'Room is required', path: ['room'] }
  )
  .transform((data) => {
    // meeting_url is only meaningful for online sessions; clear it for in_person.
    if (data.delivery_mode === 'in_person') {
      data.meeting_url = undefined;
    }
    return { ...data };
  });

export const sessionSchema = z.preprocess(joinDateAndTime, sessionFields);

export type SessionInput = z.infer<typeof sessionSchema>;

export const trainerResourceSchema = z.object({
  resource_url: resourceUrlField,
});

export type TrainerResourceInput = z.infer<typeof trainerResourceSchema>;