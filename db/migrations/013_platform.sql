-- Migration 013: photos, account links, richer notifications, coordinator learner profile
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS photo_data BYTEA,
  ADD COLUMN IF NOT EXISTS photo_mime TEXT,
  ADD COLUMN IF NOT EXISTS availability_note TEXT;

CREATE TABLE IF NOT EXISTS account_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS body TEXT;

-- A coordinator is also a person who may take part in workshops
CREATE OR REPLACE FUNCTION add_default_role() RETURNS trigger AS $$
BEGIN
  INSERT INTO user_roles (user_id, role) VALUES (NEW.id, NEW.role) ON CONFLICT DO NOTHING;
  IF NEW.role = 'coordinator' THEN
    INSERT INTO user_roles (user_id, role) VALUES (NEW.id, 'learner') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
INSERT INTO user_roles (user_id, role) SELECT user_id, 'learner' FROM user_roles WHERE role = 'coordinator'
  ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION notify_announcement() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications (user_id, enrollment_id, kind, dedupe, body)
  SELECT e.learner_id, e.id, 'announcement', NEW.id::text, NEW.body
  FROM enrollments e WHERE e.session_id = NEW.session_id AND e.status = 'active'
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS announcements_notify ON announcements;
CREATE TRIGGER announcements_notify AFTER INSERT ON announcements
  FOR EACH ROW EXECUTE FUNCTION notify_announcement();
