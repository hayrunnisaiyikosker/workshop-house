-- Migration 011: explicit booking states, payment records and in-app notifications
ALTER TABLE enrollments
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (payment_status IN ('not_required', 'unpaid', 'processing', 'failed', 'paid')),
  ADD COLUMN IF NOT EXISTS booking_state TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (booking_state IN ('held', 'payment_pending', 'confirmed', 'expired', 'cancelled', 'payment_failed'));

CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  amount_try NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_success ON payments (enrollment_id) WHERE status = 'succeeded';

CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enrollment_id UUID REFERENCES enrollments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  dedupe TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  UNIQUE (enrollment_id, kind, dedupe)
);

-- State is derived from the facts on the row, so every code path agrees
CREATE OR REPLACE FUNCTION set_booking_state() RETURNS trigger AS $$
BEGIN
  IF NEW.paid_at IS NOT NULL THEN NEW.payment_status := 'paid';
  ELSIF NEW.payment_due_at IS NULL THEN NEW.payment_status := 'not_required';
  ELSIF NEW.payment_status IN ('not_required', 'paid') THEN NEW.payment_status := 'unpaid';
  END IF;
  NEW.booking_state := CASE
    WHEN NEW.status = 'cancelled' AND NEW.paid_at IS NULL AND NEW.payment_due_at <= NEW.cancelled_at THEN 'expired'
    WHEN NEW.status = 'cancelled' THEN 'cancelled'
    WHEN NEW.payment_status = 'processing' THEN 'payment_pending'
    WHEN NEW.payment_status = 'failed' THEN 'payment_failed'
    WHEN NEW.payment_status = 'unpaid' THEN 'held'
    ELSE 'confirmed'
  END;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS enrollments_state ON enrollments;
CREATE TRIGGER enrollments_state BEFORE INSERT OR UPDATE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION set_booking_state();

UPDATE enrollments SET status = status;

-- Deferred to commit, so it sees the final state of the transaction
CREATE OR REPLACE FUNCTION notify_booking_state() RETURNS trigger AS $$
DECLARE e enrollments%ROWTYPE;
BEGIN
  SELECT * INTO e FROM enrollments WHERE id = NEW.id;
  IF FOUND AND e.booking_state IN ('held', 'confirmed', 'expired', 'payment_failed')
     AND (TG_OP = 'INSERT' OR e.booking_state IS DISTINCT FROM OLD.booking_state) THEN
    INSERT INTO notifications (user_id, enrollment_id, kind, dedupe)
    VALUES (e.learner_id, e.id, e.booking_state, txid_current()::text)
    ON CONFLICT DO NOTHING;
    IF e.booking_state = 'confirmed' AND e.paid_at IS NOT NULL THEN
      INSERT INTO notifications (user_id, enrollment_id, kind, dedupe)
      VALUES (e.learner_id, e.id, 'payment_succeeded', txid_current()::text)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS enrollments_notify ON enrollments;
CREATE CONSTRAINT TRIGGER enrollments_notify AFTER INSERT OR UPDATE ON enrollments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION notify_booking_state();
