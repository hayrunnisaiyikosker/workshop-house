# Scope extension: paid workshops and 24-hour seat hold

The SRS (1.2) excludes payment. The instructor requested it, so it is recorded here; the SRS is unchanged.

## Rules
- Price is set per course (TRY). Free courses are confirmed immediately.
- A paid reservation holds one seat for `HOLD_HOURS` (24), never past the session start.
- Unpaid holds expire on the server (every request and once a minute) and release the seat.
- Capacity is checked under a row lock on the session.
- Check-in code, meeting link and materials stay locked until payment is confirmed.

## States
Booking: held, payment_pending, confirmed, expired, cancelled, payment_failed.
Payment (separate): not_required, unpaid, processing, failed, paid.

## Payment modes
- Default: a coordinator confirms payment by hand.
- `PAYMENT_MODE=sandbox`: test checkout, no money, no card data. Anyone can "pay" in this mode.
- A real provider plugs into `src/services/payment-provider.ts` and must verify callback signatures
  before calling `completePayment`, which applies each reference only once.

## Refunds
Cancelling a paid booking returns 95% to the card (demo) or to the in-app balance; there is no fee when the workshop is suspended. See `/policy`.

## Not covered
Invoices and email notifications (no email provider configured).
Notifications are in-app only.
