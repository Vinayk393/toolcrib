# Toolcrib

![Toolcrib equipment scheduling product illustration](frontend/public/toolcrib-cover.png)

**[Live demo](https://toolcrib-gilt.vercel.app/)** · [Deployment guide](docs/vercel-deployment.md)

An equipment checkout and reservation ledger for a lab, makerspace, or club. Java 21 / Spring Boot 3.5, PostgreSQL 16, and Next.js 16 with a same-origin session-based API.

## Run the complete demo

Requires Docker Engine/Desktop with Compose v2, a running Docker daemon, and internet access to pull images and build dependencies. From a fresh clone:

```sh
git clone https://github.com/Vinayk393/toolcrib.git
cd toolcrib
docker compose up --build
```

Open **http://localhost:3000** once all services are healthy. Backend and database are internal to Compose; only the frontend is published on loopback port 3000. No `.env` is necessary for the synthetic demo; `.env.example` documents the options.

| Role | Email | Demo-only password |
| --- | --- | --- |
| Organizer | organizer@demo.local | DemoOrg!2026 |
| Member | member@demo.local | DemoMember!2026 |
| Second member | member2@demo.local | DemoMember!2026 |

Complete a handoff:

1. Sign in as the member, choose **SOL-01**, select **Reserve**, and keep the default current start with an end one hour later. Confirm the reservation.
2. Open a separate private browser session as the organizer. Under **Organizer → Pickups**, find SOL-01 and choose **Mark picked up**.
3. In the member session, open **My reservations** (refresh if already open) and choose **Return**.

The start time must already have arrived for pickup. Future bookings remain visible in Pickups but cannot be picked up early.

The `demo` profile seeds eight items, three synthetic accounts, a currently valid pickup, an active checkout, one overdue checkout on AUD-02, a past return, an upcoming booking, and one active maintenance window on PRT-01. Seeder IDs are stable; restarting preserves state instead of resetting borrowers' changes. For a fresh demo, deliberately discard its database with `docker compose down -v`, then start again. Production does not activate the demo profile by default; use your own credentials, TLS, and Secure session cookies outside this local demo.

## Architecture and correctness

The browser calls only `/api/v1/...` on the Next.js origin. A Next.js rewrite proxies to `BACKEND_INTERNAL_URL` (localhost:8080 for local development, backend:8080 during the Compose build). Cookies stay on the browser's frontend origin. `JSESSIONID` is HttpOnly/SameSite=Lax; CSRF mutations echo the readable `XSRF-TOKEN` cookie as `X-XSRF-TOKEN`. The helper refreshes the token before mutations, including after authentication changes. Login is form-urlencoded; registration is JSON and always assigns MEMBER.

All six state changes are transactional: reserve, cancel, pickup, return, create maintenance, and resolve maintenance. They acquire `SELECT id FROM equipment WHERE id = ? FOR UPDATE` before reading decision-making state or writing it. For existing reservation/window IDs, a preliminary immutable equipment-ID lookup determines the lock key; the mutable state is read or conditionally updated after acquiring the equipment lock. Organizer equipment edits and archive also lock the row. No Java `synchronized` block coordinates bookings.

PostgreSQL independently enforces two safety nets:

- `excl_no_overlapping_active_reservations`: GiST exclusion over half-open `[start,end)` ranges for CONFIRMED/CHECKED_OUT bookings. Adjacent slots are legal.
- `uq_one_active_checkout_per_equipment`: partial unique index allowing at most one physical checkout per item, even when a later reservation does not overlap the overdue scheduled range.

Safe database errors match **both** SQLSTATE and constraint name. Normal overlap/maintenance conflicts are detected under the lock and include recovery availability; unknown uniqueness/exclusion failures return generic CONFLICT without SQL internals.

Overdue is calculated at read time from an injected UTC Clock: CHECKED_OUT and `end_at < now`. Overdue equipment always has `nextAvailableAt: null`; its UI says **Overdue — return pending** and hides the recovery action. Otherwise the availability search merges active booking/maintenance intervals, ceils candidate starts to a UTC quarter-hour, and finds a continuous slot within 14 days. `durationMinutes` defaults to 60 and accepts 1–20160 minutes. Booking duration remains limited by each item's `max_loan_hours`.

Maintenance creation never removes existing reservations. It returns `affectedReservations` in the same transaction; member cards and calendar responses expose `maintenanceConflict`, and pickup is blocked until the overlap is resolved or the booking is cancelled/reassigned. Organizer views include borrower identity; ordinary calendar/catalog responses do not expose another borrower's name/email/purpose.

## API map

All routes below are under `/api/v1`. Protected routes return JSON 401/403; mutations require CSRF.

| Routes | Access / purpose |
| --- | --- |
| GET /health | Public process readiness after application startup |
| GET /auth/csrf; POST /auth/register, /auth/login, /auth/logout; GET /auth/me | Session authentication; logout requires CSRF |
| GET /equipment[?durationMinutes=60]; GET /equipment/{id} | Catalog and computed availability |
| POST /organizer/equipment; PUT, DELETE /organizer/equipment/{id} | Organizer create/edit/archive; archive rejects active reservations |
| POST /reservations; POST /reservations/{id}/cancel, /return | Reserve; owner or organizer may cancel confirmed / return checked-out |
| GET /reservations/mine | Member's active, upcoming, and historical reservations |
| GET /calendar?start=ISO_INSTANT&end=ISO_INSTANT | Up to 14 days; booking and maintenance intervals, privacy filtered |
| POST /organizer/reservations/{id}/pickup | Organizer only; `start_at <= now < end_at`, physical checkout and maintenance guards |
| GET /organizer/pickups, /organizer/overdue | Organizer handoff queues with borrower details |
| GET, POST /maintenance; POST /maintenance/{id}/resolve | Organizer maintenance; create returns affected reservations |

## Local development and verification

Requires **JDK 21 including javac**, Node 22+, Docker for PostgreSQL/Testcontainers, and dependency network access.

```sh
# Database only; exposed at localhost:5432 for the local Java process
docker compose -f compose.database.yml up -d

# Terminal 1
cd backend
POSTGRES_PASSWORD=local-development-only SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run

# Terminal 2, from repository root
cd frontend
npm ci
npm run dev
```

`backend/mvnw` is a shell-only pinned Maven 3.9.9 bootstrap. It downloads and SHA-512 verifies the distribution, caches it under Maven's user directory, and then invokes Maven. It requires curl, tar, and sha512sum or shasum; no binary wrapper JAR is stored. On Windows use WSL/Git Bash with JDK 21, or install Maven 3.9.9 and run `mvn test` in backend.

Run checks:

```sh
(cd backend && ./mvnw test)
(cd frontend && npm ci && npm run lint && npm run typecheck && npm run build)
docker compose config
docker compose up --build -d --wait --wait-timeout 300
(cd frontend && npx playwright install --with-deps chromium && npm run test:e2e)
```

`ReservationConcurrencyIntegrationTest` uses Testcontainers **real PostgreSQL 16**, MockMvc HTTP handling, and a controlled Clock. Its assertions require exactly 1 created booking, 11 named overlap conflicts, and 1 active row in the 12-thread race. A separate booking/maintenance race runs five times and accepts only serialized, explicitly flagged outcomes. Other cases cover overdue availability/physical checkout, pickup window boundaries, half-open ranges and released slots, database safety-net errors, authentication, CSRF, RBAC, ownership, real session login/logout, maintenance resolution, and idempotent demo seeding. These assertions passed in the GitHub Actions run linked below; they were not executed inside the Codex sandbox.

Playwright runs the full demo stack in desktop (1280×800) and mobile (390×844) Chromium projects. Each project covers the UI reserve → organizer pickup → member return flow, inline conflict recovery, overdue recovery suppression, and horizontal-overflow checks. Fixtures create unique synthetic test items; tests do not depend on the same demo slot remaining unused.

## CI and dependency lock

[GitHub Actions](https://github.com/Vinayk393/toolcrib/actions/workflows/ci.yml) runs backend tests, frontend ESLint/typecheck/build, and the real Compose/Playwright workflow. Reports and failure traces/screenshots are uploaded as artifacts. The pinned Playwright version runs on Ubuntu 24.04; backend/frontend verification uses ubuntu-latest.

A genuine `frontend/package-lock.json` was resolved and committed by the first successful frontend CI validation. All frontend installs, including Docker, now use `npm ci`. CI has read-only repository permissions and does not modify source or regenerate the lock. To update dependencies deliberately, edit package.json, regenerate the lock locally, and verify the result before committing both files.

## Verification status

**GitHub Actions passed** for the public-preview/visual-picker update at `766fbf8`: [current verified run](https://github.com/Vinayk393/toolcrib/actions/runs/52926530375). The [original implementation run](https://github.com/Vinayk393/toolcrib/actions/runs/52922419259) is retained as historical evidence.

| Check | Observed result in Actions |
| --- | --- |
| Maven / PostgreSQL Testcontainers | 15 tests, 0 failures, 0 errors, 0 skipped; 30 domain assertions |
| 12-thread reservation race | Assertions passed: 1 × 201, 11 × 409 RESERVATION_OVERLAP, 1 active row |
| Booking/maintenance race | All 5 repeated cases passed with no unflagged conflict |
| Overdue, pickup windows, constraints, session/CSRF/RBAC/ownership | Passed, including real cookie login/logout |
| Frontend | npm ci, ESLint, TypeScript, and Next.js production build passed |
| Docker | Compose configuration passed; all three services built and became healthy |
| Browser | 6 passed (13.6s): handoff, conflict/overdue recovery, and public one-click demo on desktop 1280×800 and mobile 390×844 |

This establishes the checked workflows in CI, not production reliability or a real-group pilot. See [verification details](docs/verification.md) for the commands and scope.

Inside the Codex sandbox, POM XML, JSON/YAML, shell syntax, lock consistency, transactional lock coverage, and whitespace were statically checked. That sandbox has a Java runtime but no javac, Maven, or Docker; dependency requests returned 403 and offline npm resolution failed ENOTCACHED. Java compilation, container tests, frontend build/lint, and browser verification were therefore performed **on GitHub Actions**, not claimed as sandbox executions.

## Pilot Status

No real group pilot has been run. No borrower adoption, time-saving, reliability, or performance metrics are claimed. Organizer policies are working assumptions pending validation; see [assumptions](docs/assumptions.md), [discovery questions](docs/organizer-discovery.md), and [feedback log](docs/feedback-log.md).

## Vercel hosting

The Next.js frontend can deploy from the `frontend` root with `BACKEND_INTERNAL_URL` set to a separately hosted HTTPS Spring Boot origin. The Java process and PostgreSQL do not move into the Vercel frontend deployment. See [deployment instructions](docs/vercel-deployment.md). Live frontend: **https://toolcrib-gilt.vercel.app/**. Railway health/catalog and the Vercel HTTPS proxy, thumbnail, CSRF, Secure/HttpOnly session, and logout were verified in Actions. The updated UI suite passed all 6 desktop/mobile scenarios; see [current verification](docs/verification.md).
