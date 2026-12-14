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

The session list and session detail pages read courses, sessions and users through the repositories (the sessions service is the first one migrated). The other services (enrollment, attendance, auth, announcements, dashboard) still run parameterized SQL on the `pg` pool. Enrollment must stay there for now: its `SELECT ... FOR UPDATE` lock and the insert have to share one transaction. Moving the remaining reads behind repositories is planned work. Prisma's driver adapter opens its own connection pool, so the app currently has two pools to the same database.

## Example: listing sessions

1. The browser requests the session list with a page number.
2. The route reads the query parameters and calls the sessions service.
3. The service asks the repositories for the data it needs (courses, trainers, sessions).
4. The repository builds the query with Prisma and runs it through the `pg` driver adapter.
5. PostgreSQL returns the rows; the route renders them with Nunjucks.
6. If anything throws, the error handler answers with a generic message, never a raw database error.