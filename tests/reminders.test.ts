import { describe, it, expect } from 'vitest';
import { query } from '../src/db/pool.js';
import { sendDueReminders } from '../src/services/reminders.js';
import { googleCalendarUrl } from '../src/lib/google-calendar.js';

describe('e-mail reminders and calendar link', () => {
  it('sends one reminder per booking', async () => {
    const stamp = Date.now();
    const learner = await query<{ id: string }>(
      "INSERT INTO users (name, email, password_hash, role) VALUES ('Mail Test', $1, 'x', 'learner') RETURNING id",
      [`reminder-${stamp}@mail.example`]
    );
    const session = await query<{ id: string }>(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity)
       SELECT c.id, u.id, NOW() + INTERVAL '2 hours', NOW() + INTERVAL '3 hours', 'Room 1', 5
       FROM courses c, users u WHERE u.role = 'trainer' LIMIT 1 RETURNING id`
    );
    await query("INSERT INTO enrollments (session_id, learner_id, status, checkin_code) VALUES ($1, $2, 'active', $3)", [
      session.rows[0]!.id,
      learner.rows[0]!.id,
      `R${String(stamp).slice(-7)}`,
    ]);

    const sent: string[] = [];
    const fake = async (to: string) => void sent.push(to);
    await sendDueReminders(fake);
    await sendDueReminders(fake);
    expect(sent.filter((to) => to.startsWith(`reminder-${stamp}`))).toHaveLength(1);

    await query('DELETE FROM enrollments WHERE session_id = $1', [session.rows[0]!.id]);
    await query('DELETE FROM sessions WHERE id = $1', [session.rows[0]!.id]);
    await query('DELETE FROM users WHERE id = $1', [learner.rows[0]!.id]);
  });

  it('builds a Google Calendar link in UTC', () => {
    const url = googleCalendarUrl({
      course_title: 'Knitting',
      starts_at: new Date('2027-01-05T10:00:00Z'),
      ends_at: new Date('2027-01-05T12:00:00Z'),
      room: 'Room 1',
    });
    expect(url).toContain('dates=20270105T100000Z%2F20270105T120000Z');
  });
});
