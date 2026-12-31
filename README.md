# Workshop House

A full-stack, accessible web application for running short intensive courses and technical workshops.
Built for the **Advanced Web Programming (SFWE475)** course project.

---

## 1. Stack and architectural principles

- **Runtime and language**: Node.js 20+ with TypeScript in strict mode (`strict: true`, `noUncheckedIndexedAccess: true`), native ESM.
- **Web framework**: Express 5 with thin routes; business rules live in `src/services/`.
- **Database**: PostgreSQL 16+ with numbered SQL migrations (`db/migrations`) and a re-runnable seed (`db/seed.sql`).
- **Data access**: a repository layer (`src/lib/repositories/`) on top of **Prisma ORM** (`prisma/schema.prisma`, introspected from the SQL migrations with `prisma db pull`; the SQL files in `db/migrations` stay the source of truth). Course management (list with session counts, create, edit, delete) and the course and trainer pickers and session creation of the sessions service go through the repositories. Routes and services do not import the ORM client. The remaining reads and writes, including the session list and transactional enrollment with `SELECT ... FOR UPDATE`, still use parameterized SQL on the `pg` pool while they are migrated.
- **Validation**: server-side request validation with Zod (`src/validation/`, one schema per request type).
- **Templating**: server-rendered HTML with Nunjucks, semantic HTML5 landmarks and accessible components.
- **Sessions and auth**: `express-session` backed by PostgreSQL (`connect-pg-simple`), HTTP-only cookies, SameSite=Lax, CSRF tokens, Argon2 password hashing.
- **Accessibility**: built to conform to **WCAG 2.2 AA**.
- **Testing**: Vitest + Supertest, and accessibility audits with Playwright + `@axe-core/playwright`.

See `docs/architecture.md`, `docs/data-model.md` and `docs/bugs.md`.

---

## 2. Prerequisites

- **Node.js** `v20.0.0` or higher (verified on Node.js v24)
- **npm** `v10.0.0` or higher
- **Docker** for PostgreSQL via Docker Compose

---

## 3. Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create your environment file (PowerShell: `Copy-Item .env.example .env`):
   ```bash
   cp .env.example .env
   ```
   The default `.env` connects to the Docker Compose database on port `5435`:
   ```env
   PORT=3000
   NODE_ENV=development
   SESSION_SECRET=workshop-house-session-secret-change-in-production-123456
   DATABASE_URL=postgresql://postgres:postgrespassword@127.0.0.1:5435/workshop_house
   ```
3. Generate the Prisma client (needs `DATABASE_URL` from `.env`):
   ```bash
   npm run db:generate
   ```
4. Start PostgreSQL in the background:
   ```bash
   npm run db:up
   ```
5. Apply the numbered SQL migrations from `db/migrations`:
   ```bash
   npm run migrate
   ```
6. Load the demo data. The seed can be run more than once without creating duplicates.
   - PowerShell:
     ```powershell
     Get-Content db/seed.sql | docker compose exec -T postgres psql -U postgres -d workshop_house -1 -v ON_ERROR_STOP=1
     ```
   - bash:
     ```bash
     docker compose exec -T postgres psql -U postgres -d workshop_house -1 -v ON_ERROR_STOP=1 < db/seed.sql
     ```
7. Start the development server and open **http://localhost:3000**:
   ```bash
   npm run dev
   ```

> `db/seed.sql` is the official demo seed. `npm run seed` and `npm test` write different, random data (and `npm run seed` truncates tables), so they can desync the development database. To reset: `docker compose down -v`, then repeat steps 4 to 6.
>
> Prisma is used for reading only. Do not run `prisma migrate` or `prisma db push`: the SQL files in `db/migrations` are the source of truth. After a schema change, run `npx prisma db pull` and `npm run db:generate`.

---

## Features

- **Learner:** register or continue with Google, reserve a seat (24-hour hold), demo payment, cancel with a confirmation step, QR check-in code, notifications, access needs.
- **Trainer:** profile with photo and PDF CV, course materials, announcements, attendance, check-in and completion.
- **QR check-in:** the trainer scans the learner's QR with the device camera or types the code. The camera needs `localhost` or HTTPS.
- **Coordinator:** courses, sessions, prices, trainers, users and roles, blocking accounts, suspending sessions, enrolments.
- **Refunds:** a paid booking returns 95% to the card (demo) or to an in-app balance; no fee if the workshop is suspended. See `/policy`.
- **Security:** see `docs/security.md`.

## Optional settings (`.env`)

| Variable | Effect |
| :--- | :--- |
| `PAYMENT_MODE=sandbox` | Shows the demo payment screen. No money moves and card fields are never sent to the server. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Enables Google sign-in. Redirect URI: `http://localhost:3000/auth/google/callback`. |

To create your own coordinator: `npm run account -- coordinator you@example.com "Your Name"` and open the printed link.

**E-mail reminders:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` in `.env`, then check with `npm run mail:test -- you@example.com`. Confirmed learners get one message within 24 hours before the start. Demo (`.test`) addresses are skipped.

**Calendar:** learners can add a confirmed session with an "Add to Google Calendar" link.

**Not included:** real payment provider, two-way Google Calendar sync.

---

## 4. Demo accounts

All demo accounts share the password **`Password123!`**.

| Role | Email | Description |
| :--- | :--- | :--- |
| Coordinator | `coordinator@workshophouse.test` | Manages courses and sessions, sees the dashboard. |
| Trainer 1 | `alice.trainer@workshophouse.test` | Instructor for Chunky Knitting. Manages attendance, check-in, announcements and materials of her sessions. |
| Trainer 2 | `bob.trainer@workshophouse.test` | Instructor for Stained Glass Suncatchers. |
| Learner 1 | `charlie.learner@workshophouse.test` | Enrolled learner with check-in codes. |
| Learner 2 | `diana.learner@workshophouse.test` | Enrolled learner. |

The seed also creates three more learners (Evan, Fiona, George).

---

## 5. Project structure

- `db/migrations/`: numbered SQL migrations
- `db/seed.sql`: re-runnable demo data
- `prisma/schema.prisma`, `src/db/prisma.ts`: Prisma schema and client (the generated client in `src/generated/` is git-ignored)
- `src/lib/repositories/`: data access (course, session, user)
- `src/services/`: business rules
- `src/routes/`, `src/validation/`, `src/middleware/`, `src/views/`
- `tests/`: Vitest suites and Playwright accessibility tests
- `docs/`: architecture, data model, bug notes

---

## 6. Available scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Development server with live reload. |
| `npm run build` | Compiles TypeScript to `./dist` and copies views and migrations. |
| `npm start` | Runs the compiled server. |
| `npm test` | Runs the Vitest unit and integration tests. Writes test data to the configured database. |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run test:a11y` | Playwright and axe-core accessibility tests. |
| `npm run migrate` | Applies pending SQL migrations. |
| `npm run seed` | Developer seed (`src/db/seed.ts`); resets tables. Prefer `db/seed.sql` for the demo. |
| `npm run db:up` | Starts the Docker PostgreSQL container. |

---

### Running the browser tests safely

Use a separate database, because the tests expect the `npm run seed` data, which **deletes everything** in the database it runs on. Stop `npm run dev` first. PowerShell:

```powershell
docker compose exec -T postgres createdb -U postgres workshop_house_test
$env:DATABASE_URL="postgresql://postgres:postgrespassword@127.0.0.1:5435/workshop_house_test"
npm run migrate
npm run seed
npm run test:a11y
Remove-Item Env:DATABASE_URL
```

## 7. Core business rules

- **Concurrent enrollment**: enrollment runs in one SQL transaction with `SELECT ... FROM sessions WHERE id=$1 FOR UPDATE`. Two simultaneous requests for the last seat give exactly one success and one refusal.
- **Dynamic seats**: remaining seats are computed on query (`capacity - active enrollments`), never stored.
- **Seat reclaim and re-enrollment**: cancelling frees the seat; re-enrolling reactivates the previous row without duplicates (`UNIQUE (session_id, learner_id)`).
- **Capacity floor**: capacity cannot be reduced below the number of active enrollments.
- **Trainer isolation**: trainers can only manage their own sessions; other sessions return `403`.
- **Resource protection**: material links are visible only to enrolled learners, the session trainer and coordinators.
- **Check-in window**: code check-in opens 30 minutes before the start and closes at the end of the session. Cancelled enrollments, invalid codes and codes of other sessions are rejected; scanning the same code twice creates no duplicate.

---

## 8. Accessibility (WCAG 2.2 AA)

- Semantic landmarks and a skip link to `#main-content` on every page.
- Form errors appear in an accessible summary (`role="alert"`) with links to invalid fields (`aria-describedby`, `aria-invalid`).
- Flash messages use `role="status"` and `role="alert"` live regions.
- Contrast of at least 4.5:1, touch targets of at least 44x44 px, usable at 200% zoom.
- `/preferences` offers font scaling (100%, 125%, 150%), high contrast, reduced motion and keyboard shortcuts.
- Keyboard shortcuts use `Alt + Shift` (WCAG 2.1.4): `S` browse workshops, `M` my sessions, `D` dashboard, `A` trainer attendance, `K` focus check-in code, `H` keyboard help, `Esc` closes dialogs.

---

## 9. Design system

- **Design tokens (`public/css/theme.css`)**: Centralized CSS custom properties for light (`:root`) and dark (`[data-theme="dark"]`) themes (`--bg`, `--surface`, `--ink`, `--primary`, `--primary-contrast`, `--footer-bg`, `--footer-ink`) plus decorative soft card tints (`--tint-sage`, `--tint-blush`, `--tint-lavender`). Typography pairs self-hosted **DM Serif Display** (headings) with **Source Sans 3** (body/UI), set in `public/css/studio.css`.
- **Dark mode (`public/js/theme-toggle.js`, `src/views/components/theme-toggle.njk`)**: Defaults to `prefers-color-scheme`, persists user selection in `localStorage` (`wh-theme`), and applies `data-theme` in `<head>` before first paint to prevent a flash of unstyled content.
- **Hero slider (`src/views/components/hero.njk`, `public/js/hero-slider.js`)**: 3-slide image carousel under `public/images/hero/` (`hero-1.jpg`, `hero_2.jpg`, `hero_3.jpg`) with overhanging caption card on desktop, 5-second autoplay, pause/play control (WCAG 2.2.2), hover/focus pause, `prefers-reduced-motion` respect, prev/next arrows, dot pagination, keyboard arrow navigation, and touch swipe.
- **Site photography**: Site photography under `public/images/` is AI-generated for demonstration purposes. Missing image files fall back to tinted placeholders or initials without broken image icons.

---

## 10. License

Course project, Advanced Web Programming (SFWE475). All rights reserved.

## Demo video
https://drive.google.com/file/d/1eKYojvTubY6-7qlq89uQZEt9YY9Y5CZC/view?usp=sharing