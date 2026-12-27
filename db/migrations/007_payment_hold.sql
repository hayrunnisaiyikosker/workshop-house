-- Migration 007: course price and 24-hour seat hold until payment
ALTER TABLE courses ADD COLUMN IF NOT EXISTS price_try NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (price_try >= 0);
ALTER TABLE enrollments
  ADD COLUMN IF NOT EXISTS payment_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS enrollments_unpaid_idx ON enrollments (payment_due_at)
  WHERE status = 'active' AND paid_at IS NULL;
