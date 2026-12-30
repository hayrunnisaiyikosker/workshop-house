import { Router, type Request, type Response } from 'express';
import { requireRole } from '../middleware/requireRole.js';
import { getPaymentProvider } from '../services/payment-provider.js';
import {
  getBooking,
  startCheckout,
  getPendingPayment,
  completePayment,
  listNotifications,
  markNotificationsRead,
  verifyBooking,
} from '../services/bookings.js';
import { listLearnerEnrollments } from '../services/enrollment.js';
import { getWallet, payWithWallet } from '../services/refunds.js';
import { dayKey } from '../lib/dates.js';

export const bookingsRouter = Router();
const learner = requireRole('learner');

const notFound = (res: Response) =>
  res.status(404).render('pages/error.njk', {
    pageTitle: '404 Not Found',
    statusCode: 404,
    title: 'Booking not found',
    message: 'There is no such booking on your account.',
  });

bookingsRouter.get('/bookings/:id', learner, async (req: Request, res: Response) => {
  const booking = await getBooking(req.params['id'] as string, req.currentUser!.id);
  if (!booking) return notFound(res);
  res.render('pages/booking.njk', {
    pageTitle: 'Your booking - Workshop House',
    booking,
    online: getPaymentProvider() !== null,
    wallet: await getWallet(req.currentUser!.id),
  });
});

bookingsRouter.get('/bookings/:id/paid', learner, async (req: Request, res: Response) => {
  const booking = await getBooking(req.params['id'] as string, req.currentUser!.id);
  if (!booking) return notFound(res);
  if (booking.payment_status !== 'paid') return res.redirect(`/bookings/${booking.id}`);
  res.render('pages/payment-success.njk', { pageTitle: 'Payment received - Workshop House', booking });
});

bookingsRouter.get('/policy', async (req: Request, res: Response) => {
  const wallet = req.currentUser ? await getWallet(req.currentUser.id) : null;
  res.render('pages/policy.njk', { pageTitle: 'Cancellation and refunds - Workshop House', wallet });
});

bookingsRouter.post('/bookings/:id/pay-balance', learner, async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const ok = await payWithWallet(id, req.currentUser!.id);
  if (!ok) req.session.flashError = 'We could not use your balance for this booking.';
  res.redirect(`/bookings/${encodeURIComponent(id)}${ok ? '/paid' : ''}`);
});

bookingsRouter.post('/bookings/:id/pay', learner, async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const provider = getPaymentProvider();
  const url = provider ? await startCheckout(id, req.currentUser!.id, provider) : null;
  if (!url) {
    req.session.flashError = 'This booking cannot be paid online. Check its status below.';
    return res.redirect(`/bookings/${encodeURIComponent(id)}`);
  }
  res.redirect(url);
});

// Test checkout: exists only in sandbox mode and moves no money
bookingsRouter.get('/payments/sandbox/:reference', learner, async (req: Request, res: Response) => {
  const payment = getPaymentProvider()?.name === 'sandbox'
    ? await getPendingPayment(req.params['reference'] as string, req.currentUser!.id)
    : null;
  if (!payment) return notFound(res);
  res.render('pages/sandbox-checkout.njk', { pageTitle: 'Test payment - Workshop House', payment });
});

bookingsRouter.post('/payments/sandbox/:reference', learner, async (req: Request, res: Response) => {
  const payment = getPaymentProvider()?.name === 'sandbox'
    ? await getPendingPayment(req.params['reference'] as string, req.currentUser!.id)
    : null;
  if (!payment) return notFound(res);
  const outcome = await completePayment(payment.reference, req.body.result === 'success');
  const messages = {
    paid: ['flashSuccess', 'Payment received.'],
    failed: ['flashError', 'Test payment unsuccessful. You can try again before the hold ends.'],
    too_late: ['flashError', 'The hold has ended, so the booking was not confirmed. Reserve again if seats remain.'],
    ignored: ['flashError', 'This payment was already processed.'],
  } as const;
  const [kind, text] = messages[outcome];
  req.session[kind] = text;
  res.redirect(`/bookings/${payment.enrollment_id}${outcome === 'paid' ? '/paid' : ''}`);
});

const FILTERS: Record<string, { label: string; kinds: string[] }> = {
  booking: { label: 'Booking updates', kinds: ['held', 'confirmed', 'payment_succeeded', 'payment_failed', 'expired'] },
  upcoming: { label: 'Upcoming sessions', kinds: ['upcoming'] },
  announcements: { label: 'Announcements', kinds: ['announcement'] },
  expiry: { label: 'Reservation reminders', kinds: ['expiring'] },
};

bookingsRouter.get('/notifications', learner, async (req: Request, res: Response) => {
  const type = String(req.query['type'] ?? '');
  const all = await listNotifications(req.currentUser!.id);
  const items = FILTERS[type] ? all.filter((n) => FILTERS[type]!.kinds.includes(n.kind)) : all;
  const today = dayKey(new Date());
  res.render('pages/notifications.njk', {
    pageTitle: 'Notifications - Workshop House',
    type: FILTERS[type] ? type : '',
    filters: FILTERS,
    hasUnread: all.some((n) => !n.read_at),
    groups: [
      { label: 'Today', items: items.filter((n) => dayKey(n.created_at) === today) },
      { label: 'Earlier', items: items.filter((n) => dayKey(n.created_at) !== today) },
    ].filter((g) => g.items.length > 0),
  });
});

bookingsRouter.post('/notifications/read', learner, async (req: Request, res: Response) => {
  const id = typeof req.body.id === 'string' ? req.body.id : undefined;
  await markNotificationsRead(req.currentUser!.id, id);
  res.redirect('/notifications');
});

bookingsRouter.all('/verify', learner, async (req: Request, res: Response) => {
  const code = String(req.body?.code ?? '').trim().slice(0, 32);
  const sessionId = String(req.body?.session ?? '');
  res.render('pages/verify.njk', {
    pageTitle: 'Verify a booking - Workshop House',
    code,
    sessionId,
    mine: (await listLearnerEnrollments(req.currentUser!.id)).filter((e) => e.status === 'active'),
    outcome: req.method === 'POST' && code ? await verifyBooking(req.currentUser!.id, code, sessionId) : null,
  });
});
