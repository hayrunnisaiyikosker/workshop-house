import { buildCalendar } from '../lib/calendar.js';
import { Router, type Request, type Response } from 'express';
import { requireRole } from '../middleware/requireRole.js';
import { listLearnerEnrollments } from '../services/enrollment.js';
import { generateQRCodeSvg } from '../services/qr.js';
import { listAnnouncements } from '../services/announcements.js';
import { daysUntil, dayLabel } from '../lib/dates.js';

export const learnerRouter = Router();

learnerRouter.use(requireRole('learner'));

learnerRouter.get('/my-sessions', async (req: Request, res: Response) => {
  const learnerId = req.currentUser!.id;
  const enrollments = await listLearnerEnrollments(learnerId);

  // Generate SVG QR codes only for upcoming active enrollments (not yet attended/completed)
  const items = await Promise.all(
    enrollments.map(async (e) => {
      const isAttended = Boolean(e.completed || e.attendance_status === 'attended');
      const isUpcoming = e.status === 'active' && !isAttended;
      let qrSvg: string | null = null;
      // Only a confirmed booking for a session that has not ended gets a usable code
      const canCheckIn =
        isUpcoming && e.booking_state === 'confirmed' && new Date(e.ends_at).getTime() >= Date.now();
      if (canCheckIn && e.checkin_code) {
        qrSvg = await generateQRCodeSvg(e.checkin_code);
      }
      return {
        ...e,
        qr_svg: qrSvg,
        qr_href: qrSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}` : null,
      };
    })
  );

  const attendedEnrollments = items.filter((e) => e.completed || e.attendance_status === 'attended');
  const cancelledEnrollments = items.filter((e) => e.status === 'cancelled' && !e.completed && e.attendance_status !== 'attended');
  const upcomingEnrollments = items.filter((e) => e.status === 'active' && !e.completed && e.attendance_status !== 'attended');

  // Next sessions that have not ended, with the latest announcement for each
  const agenda = await Promise.all(
    upcomingEnrollments
      .filter((e) => new Date(e.ends_at).getTime() >= Date.now())
      .slice(0, 4)
      .map(async (e) => {
        const days = daysUntil(new Date(e.starts_at));
        const [latest] = await listAnnouncements(e.session_id);
        return { ...e, when: dayLabel(days), soon: days <= 3, announcement: latest?.body };
      })
  );

  const calendar = buildCalendar(
    enrollments
      .filter((e) => e.status === 'active')
      .map((e) => ({ id: e.session_id, title: e.course_title, starts_at: e.starts_at, ends_at: e.ends_at })),
    req.query['month'],
    req.query['day']
  );

  res.render('pages/learner/my-sessions.njk', {
    calendar,
    agenda,
    pageTitle: 'My Workshop Sessions - Workshop House',
    enrollments: items,
    upcomingEnrollments,
    attendedEnrollments,
    cancelledEnrollments,
  });
});
