# Toolcrib

Equipment reservations and checkout tracking for labs, makerspaces, and clubs.

## Status

Under construction. The database migration and dependency-free scheduling domain are implemented first. This is not yet a runnable full-stack demo. Session authentication source is present but unverified. Equipment API services, frontend, full-stack Compose, Testcontainers race tests, and browser tests remain to be implemented and verified.

## Implemented foundation

- PostgreSQL 16 schema with half-open reservation ranges, exclusion constraint, and partial unique checkout index.
- Explicit uniqueness constraint names for safe API conflict mapping.
- UTC scheduling with 15-minute boundaries, merged blocking intervals, a 14-day horizon, and unknown availability for overdue equipment.
- Pickup window and reservation transition rules.
- Working assumptions and organizer discovery questions.

## Run the domain checks

Requires a Java 21 JDK (including `javac`); no downloaded dependencies are needed:

```sh
sh scripts/check-domain.sh
```

The checks exercise actual domain code. They do not prove database concurrency, HTTP security, or browser behavior.

## Database development

```sh
docker compose -f compose.database.yml up -d
```

This command starts only the development database. The SQL migration lives under `backend/src/main/resources/db/migration/`. The full-stack `docker compose up --build` quickstart is not available yet.

## Intended architecture

Next.js browser UI → same-origin `/api/v1` proxy → Java 21 / Spring Boot service → PostgreSQL 16. Sessions, BCrypt, and CSRF are required for the API. Every equipment mutation must lock its equipment row in a transaction before checking or changing bookings or maintenance. Database constraints remain the final safety net.

## Pilot Status

No organizer pilot has been run. No user metrics, performance claims, or database race-test results are claimed.

See `docs/assumptions.md`, `docs/organizer-discovery.md`, and `docs/build-status.md`.
