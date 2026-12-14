# Bug notes

Format follows the Week 7 method: Symptom, Boundary, Cause, Fix, Evidence.

## Fixed bugs

### 0. Course list returned the same id for every course
| | |
|---|---|
| Symptom | Found in code review before release: every course returned by `courseRepository.findAll()` carried the id of the first course, so a session created from the course list for any other course would have been attached to the first course. |
| Boundary | Repository layer (`src/lib/repositories/course.repository.ts`), between the ORM rows and the service. |
| Cause | The row mapper used `rows[0]!.id!` instead of the id of the current row `r`. |
| Fix | The repository was rewritten for Prisma with a single `toCourse(row)` mapper used by `findAll`, `findById` and `create`, so the id always comes from the same row. |
| Evidence | Old code: `git show 5db2d4a^:src/lib/repositories/course.repository.ts`. Fix: commit `5db2d4a`. Manual check: a session created for "Stained Glass Suncatchers" appears under that course. |

### 1. Invalid UUID in a URL reached the database
| | |
|---|---|
| Symptom | A URL with a malformed id (for example `/sessions/abc`) failed with a server error instead of a clean 404. |
| Boundary | Route to database: the raw URL parameter reached a query on a `uuid` column. |
| Cause | Route parameters were not validated before use. |
| Fix | A `validateUuidParams` middleware checks every id parameter and answers 404 for invalid values. It is applied on the coordinator, sessions and trainer routers. |
| Evidence | Commit `c70a9b4`; tests in `tests/uuid-and-session.test.ts`. |

### 2. Re-running `db/seed.sql` duplicated an announcement
| | |
|---|---|
| Symptom | After the second seed run, `announcements` went from 1 row to 2. All other tables stayed constant. |
| Boundary | Seed script (SQL), not application code. |
| Cause | The INSERT had no fixed primary key, so `ON CONFLICT DO NOTHING` had nothing to conflict on and added a new row every run. |
| Fix | Gave the row a fixed UUID and used `ON CONFLICT (id) DO NOTHING`. |
| Evidence | Seed run twice: every statement of the second run reports `INSERT 0 0`; row counts stay at users 8, courses 2, sessions 4, enrollments 5, attendance 2, announcements 1, user_preferences 8. Commit `dc01571`. |

### 3. Migration runner could not find the moved migrations
| | |
|---|---|
| Symptom | `npm run migrate` failed with `ENOENT` on `src\src\db\migrations`. |
| Boundary | Migration runner (`src/db/migrate.ts`), path resolution. |
| Cause | After moving the SQL files to `db/migrations` at the repository root, the fallback path in the runner and the `build` copy step still pointed to `src/db/migrations`. |
| Fix | The fallback now resolves two levels up to `db/migrations`, and `npm run build` copies `db/migrations` to `dist/db/migrations`. |
| Evidence | Commit `fc3e23c`. On a clean database `npm run migrate` applies 001, 002 and 003; a second run applies nothing. |

## Known limitations (not fixed)

- **Login rate limiting:** `/auth/login` has no brute-force throttling yet. Planned: `express-rate-limit` with a 429 response.
- **Test and seed scripts write to the development database:** `npm test` and `npm run seed` insert different (random-UUID) data and `src/db/seed.ts` truncates tables, so the database can drift from `db/seed.sql`. To reset: `docker compose down -v`, then migrate and seed again.
- **Repository coverage:** the repository functions have no dedicated unit tests yet; they are covered indirectly by the integration tests.

## Security notes

- **CSRF:** state-changing requests are checked with a per-session token (`src/middleware/csrf.ts`, compared in constant time and rotated on login), in addition to the `SameSite=Lax` session cookie.