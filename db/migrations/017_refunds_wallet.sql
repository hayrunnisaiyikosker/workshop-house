ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_try NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (wallet_try >= 0);
CREATE TABLE IF NOT EXISTS refunds (
  id BIGSERIAL PRIMARY KEY,
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  amount_try NUMERIC(10,2) NOT NULL,
  fee_try NUMERIC(10,2) NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('card', 'wallet')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- A booking refunded earlier can be paid for again
DROP INDEX IF EXISTS payments_one_success;
