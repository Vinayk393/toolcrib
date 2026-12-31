# Build status

## Completed source

- Initial PostgreSQL migration, three domain classes, and executable domain checks.
- Spring Boot source for session authentication, BCrypt registration, SPA CSRF handling, UTC Clock, and safe SQL constraint error mapping (not compiled or integration-tested).
- Assumptions, discovery questions, and database-only Compose.

## Remaining

Maven Wrapper, transactional equipment services and API, security integration tests, Next.js frontend, demo seeding, full-stack Dockerfiles/Compose, Testcontainers concurrency tests, Playwright, and CI.

## Environment evidence

Java 21 runtime and Node 24 are installed; `javac` is absent. Maven and Docker executables are absent. Maven Central and npm registry HTTP requests returned 403 in this workspace. No dependency-based, database, or browser checks have run. `sh scripts/check-domain.sh` was attempted and failed with `javac: not found`; zero domain checks executed.

Do not interpret the first foundation commit as completion of Milestone 1. Database SQL and Compose require validation with PostgreSQL/Docker.

## Authentication contract (unverified source)

GET `/api/v1/auth/csrf` first. Read the `XSRF-TOKEN` cookie and echo it as `X-XSRF-TOKEN` on mutations. POST `/api/v1/auth/login` accepts form-urlencoded `username` (email) and `password`. Registration accepts JSON email/password/displayName and always creates MEMBER. Fetch CSRF again after login/logout because authentication clears the previous token. Production defaults to Secure session cookies; local HTTP development must set SESSION_COOKIE_SECURE=false. Do not expose the database or backend directly in a production deployment.

Static checks completed: POM parsed as XML; git diff whitespace validation. No compiled or runtime behavior is verified.
