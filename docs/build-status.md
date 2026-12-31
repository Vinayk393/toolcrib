# Implementation and verification ledger

## Written

- Equipment catalog/availability and organizer create/edit/archive API.
- Reservation create/cancel/pickup/return/mine/calendar API, ownership and role checks.
- Maintenance create/resolve API, affected-reservation reporting and dynamic flags.
- Row-lock coordination for all six mutations, database exclusion and partial uniqueness safety nets, safe SQLSTATE-plus-constraint mapping.
- Idempotent demo seeder with synthetic users, eight items, valid pickup, active/overdue checkouts, past return, future booking, and active printer maintenance.
- Real PostgreSQL Testcontainers concurrency, boundary, safety-net, and security tests.
- Next.js desktop/mobile frontend, CSRF helper, same-origin proxy, member and organizer workflows.
- Full stack Compose, Dockerfiles, shell Maven bootstrap, Playwright, GitHub Actions, and documentation.

## Sandbox execution

Java 21 runtime is installed; javac, Maven, and Docker are absent. npm cache has no required packages. Maven Central/npm requests returned HTTP 403. `sh scripts/check-domain.sh` failed with `javac: not found`; offline npm lock resolution failed ENOTCACHED. Java compilation/integration tests, npm lint/typecheck/build, Docker configuration/runtime, and Playwright require another environment. No passing counts are claimed.

Static review checks XML, JSON, YAML, shell syntax, endpoint/type consistency, and whitespace. It does not establish runtime correctness. CI bootstraps a genuine dependency lock and commits it only after frontend validation; normal commits do not regenerate it. See README for exact local/CI commands and initial lock behavior.

## Authentication contract

GET `/api/v1/auth/csrf` first. Read `XSRF-TOKEN` and echo it as `X-XSRF-TOKEN`. Login is form-urlencoded `username` and `password`; registration is JSON email/password/displayName and always creates MEMBER. The SPA handler accepts the raw cookie token on headers and XOR-masked form tokens. Login/logout invalidate the old CSRF token; the frontend refreshes before mutations. Demo profile disables Secure session cookies only for local HTTP; normal configuration defaults Secure=true.

## Limits pending organizer validation

No user notifications, equipment reassignment editor, lost-item resolution, identity provider, rate limiting, or organizer-role provisioning UI is implemented. Archive preserves history and refuses active reservations. Return is self-reported by a borrower or organizer. Demo schedules are relative to the first seed and are not reset on restart. Pickup/return intervals require organizer confirmation before a real pilot. This is a single-lab application without multi-tenancy.
