import { listSessionsPage, listCourseOptions, getSessionById } from '../services/sessions.js';
import { sessionFilterSchema, type SessionFilters } from '../validation/sessionFilters.js';
import { uuidParam } from '../middleware/validateUuidParams.js';
import { Router, type Request, type Response } from 'express';
import { enrollLearner, cancelEnrollment } from '../services/enrollment.js';
import { listAnnouncements } from '../services/announcements.js';
import { generateQRCodeSvg } from '../services/qr.js';
import { requireRole } from '../middleware/requireRole.js';

export const sessionsRouter = Router();
sessionsRouter.param('id', uuidParam);

function buildQuery(
  f: SessionFilters,
  over: { page?: number; view?: 'cards' | 'list' } = {}
): string {
  const page = over.page ?? f.page;
  const view = over.view ?? f.view;
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.delivery) p.set('delivery', f.delivery);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.free) p.set('free', '1');
  if (f.course) p.set('course', f.course);
  if (view !== 'cards') p.set('view', view);
  if (page > 1) p.set('page', String(page));
  const s = p.toString();
  return s ? `/sessions?${s}` : '/sessions';
}

function pageNumbers(current: number, count: number): Array<number | null> {
  const set = new Set<number>(
    [1, count, current - 1, current, current + 1].filter((n) => n >= 1 && n <= count)
  );
  const sorted = [...set].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1]! > 1) out.push(null);
    out.push(n);
  });
  return out;
}

// Session detail page
sessionsRouter.get('/', async (req: Request, res: Response) => {
  const filters = sessionFilterSchema.parse(req.query);
  const result = await listSessionsPage(filters, req.currentUser?.id);

  if (filters.page > result.pageCount) {
    return res.redirect(buildQuery(filters, { page: result.pageCount }));
  }

  const courses = await listCourseOptions();
  const pages = pageNumbers(result.page, result.pageCount).map((n) =>
    n === null
      ? { ellipsis: true }
      : { n, href: buildQuery(filters, { page: n }), current: n === result.page }
  );
  const hasFilters = Boolean(
    filters.q || filters.delivery || filters.from || filters.to || filters.free || filters.course
  );

  res.render('pages/sessions/index.njk', {
    pageTitle: 'Available Workshops & Sessions - Workshop House',
    result,
    filters,
    courses,
    hasFilters,
    pages,
    prevHref: result.page > 1 ? buildQuery(filters, { page: result.page - 1 }) : null,
    nextHref: result.page < result.pageCount ? buildQuery(filters, { page: result.page + 1 }) : null,
    cardsHref: buildQuery(filters, { view: 'cards' }),
    listHref: buildQuery(filters, { view: 'list' }),
    clearHref: buildQuery({ view: filters.view, page: 1 }),
  });
});
  

// Session detail page
sessionsRouter.get('/:id', async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const currentUserId = req.currentUser?.id;
  const currentUserRole = req.currentUser?.role;

  const [session, announcements] = await Promise.all([
    getSessionById(sessionId, currentUserId, currentUserRole),
    listAnnouncements(sessionId),
  ]);

  if (!session) {
    res.status(404);
    return res.render('pages/error.njk', {
      pageTitle: '404 Session Not Found',
      statusCode: 404,
      title: 'Session Not Found',
      message: 'The requested workshop session does not exist.',
    });
  }

  let qrSvg: string | null = null;
  if (session.my_enrollment_status === 'active' && session.my_checkin_code) {
    qrSvg = await generateQRCodeSvg(session.my_checkin_code);
  }

  res.render('pages/sessions/detail.njk', {
    pageTitle: `${session.course_title} - Workshop House`,
    session,
    announcements,
    qrSvg,
  });
});

// Enroll action (Learners only)
sessionsRouter.post('/:id/enroll', requireRole('learner'), async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const learnerId = req.currentUser!.id;

  const result = await enrollLearner(sessionId, learnerId);

  if (!result.success) {
    req.session.flashError = result.message;
    return res.redirect(`/sessions/${sessionId}`);
  }

  req.session.flashSuccess = result.reactivated
    ? 'Welcome back! Your previous enrollment has been reactivated.'
    : 'You have successfully enrolled in this workshop session!';

  res.redirect('/my-sessions');
});

// Cancel enrollment action (Learners only)
sessionsRouter.post('/:id/cancel', requireRole('learner'), async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const learnerId = req.currentUser!.id;

  const result = await cancelEnrollment(sessionId, learnerId);

  if (!result.success) {
    if (result.reason === 'ATTENDED') {
      res.status(409);
      if (req.accepts('html')) {
        return res.render('pages/error.njk', {
          pageTitle: 'Cancellation Not Allowed - Workshop House',
          statusCode: 409,
          title: 'Cancellation Not Allowed',
          message: result.message,
        });
      }
      return res.json({ error: result.message, statusCode: 409 });
    }
    req.session.flashError = result.message;
  } else {
    req.session.flashSuccess = 'Your enrollment has been cancelled.';
  }

  res.redirect('/my-sessions');
});
