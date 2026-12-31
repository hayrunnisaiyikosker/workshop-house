# Design note: Workshop House

## Problem
Short workshops run on spreadsheets and chat messages: seats get overbooked, trainers do not know who is coming, and attendance is written on paper. Workshop House is a web application where a coordinator plans courses and sessions, trainers run check-in and attendance for their own sessions, and learners enroll, cancel and check in, with a seat limit that can never be exceeded. 

## Architecture
Browser, then Express routes, Zod validation, services (business rules), repositories on Prisma, and PostgreSQL. Views are server-rendered with Nunjucks. Details and the diagram are in `docs/architecture.md`; the tables and constraints are in `docs/data-model.md`.

| Layer | Why it exists |
|---|---|
| Routes | Keep HTTP concerns (request, redirect, render) out of the rules |
| Zod schemas | Invalid input is rejected before it can reach the database |
| Services | One place for business rules such as capacity and the check-in window |
| Repositories | The only code that imports the ORM, so the ORM can change without touching services |

One path, enrolling: the learner presses Reserve, the route validates the request with Zod, the service locks the session row, counts active enrollments and inserts only if a seat is free, then PostgreSQL commits and the page is rendered again.

## Core tables
| Table | Holds | Key constraint |
|---|---|---|
| `users` | accounts and roles | unique email |
| `courses` | title, description | |
| `sessions` | course, trainer, time, room, capacity | `capacity > 0`, end after start |
| `enrollments` | a learner's seat and check-in code | unique (session, learner) |
| `attendance` | attended or absent, who, when, how | one per enrollment |
| `completions` | who recorded completion and when | one per enrollment |
| `announcements` | trainer messages for a session | |

## Key decisions
1. **SQL migrations stay the source of truth; Prisma only reads.** The numbered files in `db/migrations` define the schema, including CHECK constraints that Prisma cannot model. `prisma/schema.prisma` is produced with `prisma db pull`. Rejected: `prisma migrate`, because it would compete with the existing migrations.
2. **Repository layer, migrated step by step.** Course management and session creation already use it. Rejected: rewriting every service at once, which was too risky for the time available. The switch from Drizzle to Prisma touched only the repository files and the client.
3. **Enrollment stays on plain SQL.** Taking the last seat needs `SELECT ... FOR UPDATE` and the insert in one transaction, which is simpler and safer with the `pg` pool than through the ORM.
4. **A re-runnable `db/seed.sql`.** Fixed ids and `ON CONFLICT` make the demo data reproducible from a clean database.

## Risks
| Risk | Impact | Plan |
|---|---|---|
| Two connection pools (`pg` and the Prisma adapter) to one database | More connections than needed | Finish moving reads behind repositories, then keep one pool |
| Part of the services still call the database directly | The "repository only" rule is not complete yet | Migrate the session list and dashboard reads next |
| Sign-in rate limit is kept in memory (10 posts per IP in 15 minutes) | It resets on restart and is not shared between instances | Move the counter to the database if more than one instance runs |
| The test suite and `npm run seed` write to the development database | Dev data can drift from `db/seed.sql` | Use a separate test database |
| Prisma 8 is only a release candidate and removes `db pull` and `generate` | Upgrading would break the setup | Stay on the pinned 7.10.1 until 8 is stable |