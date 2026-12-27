-- Migration 010: one account can hold several roles. users.role stays the default.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('learner', 'trainer', 'coordinator')),
  PRIMARY KEY (user_id, role)
);
INSERT INTO user_roles (user_id, role) SELECT id, role FROM users ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION add_default_role() RETURNS trigger AS $$
BEGIN
  INSERT INTO user_roles (user_id, role) VALUES (NEW.id, NEW.role) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS users_default_role ON users;
CREATE TRIGGER users_default_role AFTER INSERT OR UPDATE OF role ON users
  FOR EACH ROW EXECUTE FUNCTION add_default_role();
