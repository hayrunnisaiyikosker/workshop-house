import { getSessionAdminInfo, getSuspension } from '../services/admin.js';
import { getSessionPrices, getPaymentState, HOLD_HOURS } from '../services/payments.js';
import {
  listSessionsPage,
  listSessions,
  listCourseOptions,
  getSessionById,
  DEFAULT_COURSE_IMAGE,
  type SessionDetail,
} from '../services/sessions.js';
import { deriveCategory, sessionPhoto } from '../lib/category.js';
import { daysUntil, dayLabel } from '../lib/dates.js';
import { sessionFilterSchema, type SessionFilters } from '../validation/sessionFilters.js';
import { uuidParam } from '../middleware/validateUuidParams.js';
import { Router, type Request, type Response } from 'express';
import { enrollLearner, cancelEnrollment } from '../services/enrollment.js';
import { listAnnouncements } from '../services/announcements.js';
import { generateQRCodeSvg } from '../services/qr.js';
import { getCancelQuote } from '../services/refunds.js';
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
  if (f.price) p.set('price', f.price);
  if (f.min_price !== undefined) p.set('min_price', String(f.min_price));
  if (f.max_price !== undefined) p.set('max_price', String(f.max_price));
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

function decorate(s: SessionDetail) {
  return {
    ...s,
    category: deriveCategory(s.course_title),
    photo: sessionPhoto(s.course_title, s.course_image_url, DEFAULT_COURSE_IMAGE),
  };
}

// Next four sessions, keeping the learner's own bookings first in line
async function upcomingAgenda(userId?: string) {
  const now = Date.now();
  const suspendedIds = new Set([...(await getSessionAdminInfo())].filter(([, v]) => v.suspended_at).map(([id]) => id));
  const upcoming = (await listSessions(userId))
    .filter((s) => new Date(s.starts_at).getTime() >= now && !suspendedIds.has(s.id))
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const mine = upcoming.filter((s) => s.my_enrollment_status === 'active');
  const others = upcoming.filter((s) => s.my_enrollment_status !== 'active');
  return [...mine, ...others]
    .slice(0, 4)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
    .map((s) => {
      const days = daysUntil(new Date(s.starts_at));
      return {
        ...s,
        when: dayLabel(days),
        soon: days <= 3,
      };
    });
}

function activeChips(f: SessionFilters, courses: Array<{ id: string; title: string }>) {
  const chips: Array<{ label: string; href: string }> = [];
  const add = (label: string, patch: Partial<SessionFilters>) =>
    chips.push({ label, href: buildQuery({ ...f, ...patch, page: 1 }) });
  if (f.q) add(`Keyword: ${f.q}`, { q: undefined });
  if (f.delivery) add(f.delivery === 'online' ? 'Online' : 'In person', { delivery: undefined });
  if (f.course) add(courses.find((c) => c.id === f.course)?.title ?? 'Course', { course: undefined });
  if (f.from) add(`From ${f.from}`, { from: undefined });
  if (f.to) add(`Until ${f.to}`, { to: undefined });
  if (f.price) add(f.price === 'free' ? 'Free' : 'Paid', { price: undefined });
  if (f.min_price !== undefined) add(`From ₺${f.min_price}`, { min_price: undefined });
  if (f.max_price !== undefined) add(`Up to ₺${f.max_price}`, { max_price: undefined });
  if (f.free) add('Available seats only', { free: undefined });
  return chips;
}

// Session list page
sessionsRouter.get('/', async (req: Request, res: Response) => {
  const filters = sessionFilterSchema.parse(req.query);
  const result = await listSessionsPage(filters, req.currentUser?.id);

  if (filters.page > result.pageCount) {
    return res.redirect(buildQuery(filters, { page: result.pageCount }));
  }

  const courses = await listCourseOptions();
  const agenda = await upcomingAgenda(req.currentUser?.id);
  const pages = pageNumbers(result.page, result.pageCount).map((n) =>
    n === null
      ? { ellipsis: true }
      : { n, href: buildQuery(filters, { page: n }), current: n === result.page }
  );
  const hasFilters = Boolean(
    filters.q || filters.delivery || filters.from || filters.to || filters.free || filters.course
  );

  const prices = await getSessionPrices();
  const info = await getSessionAdminInfo();
  res.render('pages/sessions/index.njk', {
    pageTitle: 'Available Workshops & Sessions - Workshop House',
    result: {
      ...result,
      items: result.items.map((s) => ({ ...decorate(s), price: prices.get(s.id) ?? 0, suspended: Boolean(info.get(s.id)?.suspended_at) })),
    },
    filters,
    courses,
    agenda,
    chips: activeChips(filters, courses),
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
    session: decorate(session),
    price: (await getSessionPrices()).get(session.id) ?? 0,
    payment: session.my_enrollment_id ? await getPaymentState(session.my_enrollment_id) : null,
    holdHours: HOLD_HOURS,
    suspension: await getSuspension(session.id),
    ended: new Date(session.ends_at).getTime() < Date.now(),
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
  if ((await getPaymentState(result.enrollmentId)).pending) {
    req.session.flashSuccess = `Seat held for you. Pay within ${HOLD_HOURS} hours (or before the session starts) to keep it.`;
    return res.redirect(`/bookings/${result.enrollmentId}`);
  }

  res.redirect('/my-sessions');
});

// Cancel enrollment action (Learners only)
sessionsRouter.post('/:id/cancel', requireRole('learner'), async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const learnerId = req.currentUser!.id;

  // First press only asks; nothing changes until the learner confirms
  const refundTo = req.body.refund_to === 'wallet' ? 'wallet' : 'card';
  if (req.body.confirm !== 'yes') {
    const quote = await getCancelQuote(sessionId, learnerId);
    if (quote) {
      return res.render('pages/cancel-confirm.njk', { pageTitle: 'Cancel booking - Workshop House', sessionId, quote });
    }
  }

  const result = await cancelEnrollment(sessionId, learnerId, refundTo);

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
