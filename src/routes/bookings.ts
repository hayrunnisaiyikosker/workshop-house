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
} from '../services/bookings.js';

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
  });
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
    paid: ['flashSuccess', 'Test payment successful. Your enrollment is confirmed.'],
    failed: ['flashError', 'Test payment unsuccessful. You can try again before the hold ends.'],
    too_late: ['flashError', 'The hold has ended, so the booking was not confirmed. Reserve again if seats remain.'],
    ignored: ['flashError', 'This payment was already processed.'],
  } as const;
  const [kind, text] = messages[outcome];
  req.session[kind] = text;
  res.redirect(`/bookings/${payment.enrollment_id}`);
});

bookingsRouter.get('/notifications', learner, async (req: Request, res: Response) => {
  const items = await listNotifications(req.currentUser!.id);
  await markNotificationsRead(req.currentUser!.id);
  res.render('pages/notifications.njk', { pageTitle: 'Notifications - Workshop House', items });
});
