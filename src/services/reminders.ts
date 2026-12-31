import { query } from '../db/pool.js';
import { env } from '../config/env.js';
import { mailEnabled, sendMail } from './mailer.js';

type Reminder = {
  id: string;
  email: string;
  name: string;
  title: string;
  starts_at: Date;
  room: string | null;
  delivery_mode: string;
};

/** E-mails confirmed learners once, within 24 hours before their session starts. */
export async function sendDueReminders(send: typeof sendMail = sendMail): Promise<number> {
  // Claim the rows first, so two runs never send the same reminder
  const { rows } = await query<Reminder>(
    `UPDATE enrollments e SET reminder_sent_for = s.starts_at
     FROM sessions s, courses c, users u
     WHERE s.id = e.session_id AND c.id = s.course_id AND u.id = e.learner_id
       AND e.status = 'active' AND e.booking_state = 'confirmed'
       AND s.suspended_at IS NULL AND u.blocked_at IS NULL
       AND u.email NOT LIKE '%.test'
       AND s.starts_at BETWEEN NOW() AND NOW() + INTERVAL '24 hours'
       AND e.reminder_sent_for IS DISTINCT FROM s.starts_at
     RETURNING e.id, u.email, u.name, c.title, s.starts_at, s.room, s.delivery_mode`
  );

  let sent = 0;
  for (const r of rows) {
    const when = new Intl.DateTimeFormat('en-GB', {
      timeZone: env.APP_TIMEZONE,
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(r.starts_at);
    const where = r.delivery_mode === 'online' ? 'Online' : (r.room ?? '');
    try {
      await send(
        r.email,
        `Reminder: ${r.title}`,
        `Hello ${r.name},\n\n"${r.title}" starts on ${when}.\nWhere: ${where}\n\n` +
          'Your check-in code is on the My sessions page.\n\nWorkshop House'
      );
      sent += 1;
    } catch (err) {
      console.error('Reminder e-mail failed', err);
      await query('UPDATE enrollments SET reminder_sent_for = NULL WHERE id = $1', [r.id]); // try again later
    }
  }
  return sent;
}

export function startReminderJob(): void {
  if (!mailEnabled()) return;
  const run = () => sendDueReminders().catch((err) => console.error('Reminder job failed', err));
  void run();
  setInterval(run, 10 * 60_000).unref();
}
