-- Manual rollback of multiple roles (migrations 010 and the trigger change in 013).
-- Run only together with code that predates user_roles. Users, passwords, bookings and
-- assignments are untouched; users.role (the default role) remains. Extra roles are lost.
BEGIN;
DROP TRIGGER IF EXISTS users_default_role ON users;
DROP FUNCTION IF EXISTS add_default_role();
DROP TABLE IF EXISTS user_roles;
DELETE FROM _migrations WHERE name = '010_user_roles.sql';
COMMIT;
