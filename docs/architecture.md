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

The sessions service reads the course and trainer lists and creates sessions through the repositories (it is the first service migrated). The other reads and writes (session list, enrollment, attendance, auth, announcements, dashboard) still run parameterized SQL on the `pg` pool. Enrollment must stay there for now: its `SELECT ... FOR UPDATE` lock and the insert have to share one transaction. Moving the remaining reads behind repositories is planned work. Prisma's driver adapter opens its own connection pool, so the app currently has two pools to the same database.

## Example: creating a session

1. The coordinator opens the session form; the sessions service loads the course and trainer lists through the course and user repositories.
2. The coordinator submits the form; the route validates the request with a Zod schema.
3. The sessions service applies the business rules (capacity, dates).
4. The session repository inserts the row with Prisma, through the `pg` driver adapter.
5. PostgreSQL stores the row; the route redirects to the session list, which still reads through the `pg` pool.
6. If anything throws, the error handler answers with a generic message, never a raw database error.