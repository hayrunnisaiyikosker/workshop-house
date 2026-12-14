# Architecture

## Layers

```mermaid
flowchart LR
    B["Browser"] --> MW["Middleware<br/>csrf, validateUuidParams"]
    MW --> R["Express routes<br/>src/routes"]
    R --> V["Zod schemas<br/>src/validation"]
    R --> S["Services<br/>src/services"]
    S --> REPO["Repositories<br/>src/lib/repositories"]
    REPO --> ORM["Prisma ORM<br/>src/db/prisma.ts"]
    ORM -->|pg driver adapter| PG[("PostgreSQL")]
    S -->|transactions with row locks| POOL["pg Pool<br/>src/db/pool.ts"]
    POOL --> PG
    R --> N["Nunjucks views<br/>src/views"]
    R -.->|errors| EH["errorHandler"]
```

## What each layer does

| Layer | Folder | Responsibility |
|---|---|---|
| Middleware | `src/middleware` | CSRF token check, UUID parameter check, central error handler |
| Routes | `src/routes` | Thin HTTP layer: read the request, call validation and services, render a view |
| Validation | `src/validation` | One Zod schema per request type; invalid input never reaches the database |
| Services | `src/services` | Business rules (capacity, check-in window, trainer isolation) |
| Repositories | `src/lib/repositories` | The only place that imports the ORM client; one module per table group (courses, sessions, users) |
| ORM | `src/db/prisma.ts`, `prisma/schema.prisma` | Prisma Client with the `pg` driver adapter; the schema is introspected from the SQL migrations (it also lists the `migrations` and `session` infrastructure tables) |
| Database | `db/migrations`, `db/seed.sql` | Numbered SQL migrations and a re-runnable seed |

Course management (list with session counts, create, edit, delete) is fully served by the course repository. The sessions service also uses the repositories for the course and trainer lists of the session form and for creating sessions. The other reads and writes (session list, enrollment, attendance, auth, announcements, dashboard) still run parameterized SQL on the `pg` pool. Enrollment must stay there for now: its `SELECT ... FOR UPDATE` lock and the insert have to share one transaction. Moving the remaining reads behind repositories is planned work. Prisma's driver adapter opens its own connection pool, so the app currently has two pools to the same database.

## Example: creating a course

1. The coordinator submits the course form.
2. The route validates the request with the Zod schema in `src/validation/courses.ts` (title and description length); invalid input never reaches the database.
3. The course service calls `courseRepository.create`.
4. The repository inserts the row with Prisma, through the `pg` driver adapter.
5. The route redirects to the course list, which the service reads again through `courseRepository.findAllWithSessionCount`; after a page refresh the course is still there because it is stored in PostgreSQL.
6. If anything throws, the error handler answers with a generic message, never a raw database error.