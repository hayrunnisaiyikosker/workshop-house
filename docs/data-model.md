# Data Model Diagram
> `prisma/schema.prisma` is introspected from this schema with `prisma db pull`. It also contains two infrastructure tables that are not part of the domain model: `migrations` (migration tracking) and `session` (login sessions of `connect-pg-simple`, not to be confused with workshop `sessions`).

## Mermaid ER Diagram

```mermaid
erDiagram
    users {
        id uuid PK
        name text NOT NULL
        email text UNIQUE NOT NULL
        password_hash text NOT NULL
        role text NOT NULL CHECK (role IN ('learner', 'trainer', 'coordinator'))
        created_at timestamptz NOT NULL DEFAULT now()
    }

    courses {
        id uuid PK
        title text NOT NULL
        description text NOT NULL
        created_at timestamptz NOT NULL DEFAULT now()
    }

    sessions {
        id uuid PK
        course_id uuid NOT NULL FK FK_courses_id
        trainer_id uuid NOT NULL FK FK_users_id
        starts_at timestamptz NOT NULL
        ends_at timestamptz NOT NULL
        room text NOT NULL
        capacity integer NOT NULL CHECK (capacity > 0)
        resource_url text
        delivery_mode text NOT NULL DEFAULT 'in_person'
        meeting_url text
        created_at timestamptz NOT NULL DEFAULT now()
    }

    enrollments {
        id uuid PK
        session_id uuid NOT NULL FK FK_sessions_id
        learner_id uuid NOT NULL FK FK_users_id
        status text NOT NULL CHECK (status IN ('active', 'cancelled'))
        enrolled_at timestamptz NOT NULL DEFAULT now()
        cancelled_at timestamptz
        checkin_code text UNIQUE NOT NULL
    }

    attendance {
        id uuid PK
        enrollment_id uuid NOT NULL FK FK_enrollments_id
        status text NOT NULL CHECK (status IN ('attended', 'absent'))
        method text NOT NULL CHECK (method IN ('manual', 'code'))
        marked_at timestamptz NOT NULL DEFAULT now()
    }

    completions {
        id uuid PK
        enrollment_id uuid NOT NULL FK FK_enrollments_id
        recorded_by uuid NOT NULL FK FK_users_id
        completed_at timestamptz NOT NULL DEFAULT now()
    }

    announcements {
        id uuid PK
        session_id uuid NOT NULL FK FK_sessions_id
        author_id uuid NOT NULL FK FK_users_id
        body text NOT NULL
        created_at timestamptz NOT NULL DEFAULT now()
    }

    user_preferences {
        user_id uuid PK FK FK_users_id
        text_scale text NOT NULL CHECK (text_scale IN ('100', '125', '150'))
        high_contrast boolean NOT NULL DEFAULT FALSE
        reduced_motion boolean NOT NULL DEFAULT FALSE
        shortcuts_enabled boolean NOT NULL DEFAULT TRUE
    }

    %% Foreign key links
    users ||--o{ enrollments : "learner enrollments"
    users ||--o{ sessions : "trainer sessions"
    users ||--o{ attendance : "attendance records"
    users ||--o{ completions : "completion records"
    users ||--o{ announcements : "authored announcements"
    users ||--o{ user_preferences : "user preferences"

    courses ||--o{ sessions : "scheduled sessions"

    enrollments ||--o{ attendance : "attendance entries"
    enrollments ||--o{ completions : "completion records"

    sessions ||--o{ enrollments : "session enrollments"
    sessions ||--o{ announcements : "session announcements"
```

## Important Database Constraints

### `CHECK (capacity > 0)` on `sessions`

**Why it exists:** Ensures a session always has at least one seat available. A session with zero or negative capacity would be nonsensical and would allow infinite enrollments, breaking the business rule that "capacity cannot be lowered below active enrollments" (BR-08).

**Enforcement:** `CHECK (capacity > 0)` in the SQL migration `001_initial_schema.sql:32`. Prisma does not model CHECK constraints, so the database itself enforces it. The rule is also checked in the service layer via `src/services/sessions.ts:253`.

### `uq_session_learner` on `enrollments`

**Why it exists:** Ensures a learner can only have one enrollment row per session (active or cancelled). Prevents duplicate enrollment records, which would cause ambiguity in attendance tracking, check-in code generation, and seat counting.

**Enforcement:** `CONSTRAINT uq_session_learner UNIQUE (session_id, learner_id)` in migration `001_initial_schema.sql:47`. The `ON CONFLICT (session_id, learner_id) DO NOTHING` in `db/seed.sql` depends on this constraint.

### `role IN ('learner', 'trainer', 'coordinator')` on `users`

**Why it exists:** Restricts the `role` column to three valid values, preventing invalid data such as `role = 'admin'` or `role = ''`. This supports the trainer isolation business rule (trainers may only modify their own sessions) and the role-based UI rendering.

**Enforcement:** `CHECK (role IN ('learner', 'trainer', 'coordinator'))` in migration `001_initial_schema.sql:12`. Prisma does not model CHECK constraints, so the database enforces it.
## Diagram Conventions

- **PK:** Primary key
- **FK:** Foreign key (enforced via `REFERENCES ... ON DELETE CASCADE` or `ON DELETE RESTRICT`)
- **NOT NULL:** Column cannot be NULL
- **UNIQUE:** Column or compound constraint must contain unique values
- **CHECK:** Domain constraint on allowed values or range
## Later additions (migrations 004 onwards)

- `users`: trainer profile and photo, access needs, `cv_data`, `blocked_at`, `google_sub`, `wallet_try`.
- `user_roles`: one account can hold several roles.
- `payments` and `refunds`: demo payment attempts and refunds (amount, fee, card or balance). No card data is stored.
- `notifications`, `account_tokens`, `audit_log` and course materials support messages, one-time password links, admin history and files.

The SQL files in `db/migrations` are the source of truth.
