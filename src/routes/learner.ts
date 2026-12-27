import { Router, type Request, type Response } from 'express';
import { requireRole } from '../middleware/requireRole.js';
import { listLearnerEnrollments } from '../services/enrollment.js';
import { generateQRCodeSvg } from '../services/qr.js';
import { listAnnouncements } from '../services/announcements.js';
import { getProfile, updateProfile } from '../services/account.js';
import { profileSchema, ACCESS_OPTIONS } from '../validation/account.js';
import { formatZodErrors } from '../a11y/errors.js';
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
      if (isUpcoming && e.checkin_code) {
        qrSvg = await generateQRCodeSvg(e.checkin_code);
      }
      return {
        ...e,
        qr_svg: qrSvg,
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

  res.render('pages/learner/my-sessions.njk', {
    agenda,
    pageTitle: 'My Workshop Sessions - Workshop House',
    enrollments: items,
    upcomingEnrollments,
    attendedEnrollments,
    cancelledEnrollments,
  });
});

learnerRouter.get('/profile', async (req: Request, res: Response) => {
  const profile = await getProfile(req.currentUser!.id);
  res.render('pages/learner/profile.njk', {
    pageTitle: 'My Profile - Workshop House',
    profile,
    options: ACCESS_OPTIONS,
    saved: req.query['saved'] === '1',
  });
});

learnerRouter.post('/profile', async (req: Request, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    const profile = await getProfile(req.currentUser!.id);
    return res.status(422).render('pages/learner/profile.njk', {
      pageTitle: 'My Profile - Workshop House',
      profile: {
        ...profile,
        name: String(req.body.name ?? ''),
        access_note: String(req.body.access_note ?? ''),
      },
      options: ACCESS_OPTIONS,
      errors: formatZodErrors(parsed.error),
    });
  }
  await updateProfile(req.currentUser!.id, parsed.data);
  res.redirect('/profile?saved=1');
});
