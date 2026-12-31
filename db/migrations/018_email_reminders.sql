-- The session start a reminder e-mail was sent for; a moved session gets a new reminder
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS reminder_sent_for TIMESTAMPTZ;
