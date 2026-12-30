# Security checklist (OWASP Top 10:2025)

A code review and automated tests, not a penetration test.

| Risk | In place | Still open |
|---|---|---|
| A01 Broken access control | Role checks, ownership checks, CSRF tokens | Tests cover only the main cases |
| A02 Security misconfiguration | Security headers, script CSP, secrets in .env | Style CSP; review hosting settings at launch |
| A03 Supply chain | Lock file, npm audit | Remaining advisories |
| A04 Cryptographic failures | Argon2, hashed one-time links, secure cookies in production | HTTPS comes with hosting |
| A05 Injection | Parameterised SQL, Zod, template autoescaping | |
| A06 Insecure design | Seat locking, payment holds, no card data | Written threat model |
| A07 Authentication | Session renewal, attempt limit (production), weak password block, account blocking | Email verification, two-factor |
| A08 Integrity | Uploads checked by content | Signed payment callbacks once a real provider exists |
| A09 Logging and alerting | Admin audit log, error reference in server log | Failed sign-in log, alerts |
| A10 Exceptional conditions | One error handler, no raw errors shown | Review each form message |
