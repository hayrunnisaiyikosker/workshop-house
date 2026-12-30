import { describe, it, expect } from 'vitest';
import { query } from '../src/db/pool.js';
import { cancelEnrollment } from '../src/services/enrollment.js';
import { getWallet, splitRefund } from '../src/services/refunds.js';

describe('refunds', () => {
  it('keeps 5% and never loses a kurus', () => {
    expect(splitRefund(200)).toEqual({ paid: 200, fee: 10, refund: 190 });
    expect(splitRefund(99.99)).toEqual({ paid: 99.99, fee: 5, refund: 94.99 });
    expect(splitRefund(200, true).refund).toBe(200);
  });

  it('adds the refund to the balance once', async () => {
    const { rows } = await query<{ id: string; learner_id: string; session_id: string; course_id: string }>(
      `SELECT e.id, e.learner_id, e.session_id, s.course_id FROM enrollments e JOIN sessions s ON s.id = e.session_id
       WHERE e.status = 'active' AND s.starts_at > NOW()
         AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.enrollment_id = e.id) LIMIT 1`
    );
    const row = rows[0]!;
    await query('UPDATE courses SET price_try = 200 WHERE id = $1', [row.course_id]);
    await query('UPDATE enrollments SET paid_at = NOW() WHERE id = $1', [row.id]);
    const before = await getWallet(row.learner_id);

    const first = await cancelEnrollment(row.session_id, row.learner_id, 'wallet');
    expect(first).toEqual({ success: true });
    expect((await cancelEnrollment(row.session_id, row.learner_id, 'wallet')).success).toBe(false);
    expect(await getWallet(row.learner_id)).toBe(before + 190);
  });
});
