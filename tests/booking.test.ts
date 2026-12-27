import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';
import { enrollLearner } from '../src/services/enrollment.js';
import { getPaymentProvider } from '../src/services/payment-provider.js';
import { startCheckout, completePayment, getBooking } from '../src/services/bookings.js';

describe('Paid booking', () => {
  let sessionId: string;
  let a: string;
  let b: string;

  const id = async (email: string) =>
    (await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email])).rows[0]!.id;

  beforeAll(async () => {
    process.env['PAYMENT_MODE'] = 'sandbox';
    await seed();
    a = await id('diana.learner@workshophouse.test');
    b = await id('charlie.learner@workshophouse.test');
    const s = (await query<{ id: string; course_id: string }>(
      "SELECT id, course_id FROM sessions WHERE room = 'Studio B'"
    )).rows[0]!;
    sessionId = s.id;
    await query('UPDATE courses SET price_try = 500 WHERE id = $1', [s.course_id]);
    await query('DELETE FROM enrollments WHERE session_id = $1', [sessionId]);
    await query('UPDATE sessions SET capacity = 1 WHERE id = $1', [sessionId]);
  });

  afterAll(async () => {
    delete process.env['PAYMENT_MODE'];
    await seed();
    await pool.end();
  });

  it('gives the last seat to only one of two simultaneous learners, then confirms once', async () => {
    const results = await Promise.all([enrollLearner(sessionId, a), enrollLearner(sessionId, b)]);
    const winners = results.filter((r) => r.success);
    expect(winners).toHaveLength(1);

    const owner = results[0]!.success ? a : b;
    const other = owner === a ? b : a;
    const booking = (winners[0] as { enrollmentId: string }).enrollmentId;
    expect((await getBooking(booking, owner))?.booking_state).toBe('held');
    expect(await getBooking(booking, other)).toBeNull();

    const provider = getPaymentProvider()!;
    expect(await startCheckout(booking, other, provider)).toBeNull();

    const first = (await startCheckout(booking, owner, provider))!;
    expect(await startCheckout(booking, owner, provider)).toBe(first);
    expect(await completePayment(first.split('/').pop()!, false)).toBe('failed');
    expect((await getBooking(booking, owner))?.booking_state).toBe('payment_failed');

    const retry = (await startCheckout(booking, owner, provider))!.split('/').pop()!;
    expect(await completePayment(retry, true)).toBe('paid');
    expect(await completePayment(retry, true)).toBe('ignored');
    expect((await getBooking(booking, owner))?.booking_state).toBe('confirmed');

    const notes = await query<{ kind: string }>(
      "SELECT kind FROM notifications WHERE enrollment_id = $1 AND kind = 'payment_succeeded'",
      [booking]
    );
    expect(notes.rows).toHaveLength(1);
  });
});
