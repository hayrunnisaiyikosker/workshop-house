-- Migration 003: Delivery mode and meeting URL for sessions
-- Existing sessions default to 'in_person'; meeting_url only meaningful for online.

ALTER TABLE sessions
  ADD COLUMN delivery_mode TEXT NOT NULL DEFAULT 'in_person'
    CHECK (delivery_mode IN ('in_person', 'online')),
  ADD COLUMN meeting_url TEXT
    CHECK (delivery_mode = 'online' OR meeting_url IS NULL),
  ADD CONSTRAINT chk_meeting_url_length
    CHECK (meeting_url IS NULL OR length(meeting_url) <= 2048);

COMMENT ON COLUMN sessions.delivery_mode IS 'How the session is delivered: in_person or online.';
COMMENT ON COLUMN sessions.meeting_url IS 'Online meeting link (http/https), only set when delivery_mode = online.';
