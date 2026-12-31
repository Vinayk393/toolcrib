# Verified implementation

Implementation commit: `09cc9df369ba84811b520fc640f9266d94ce7b06`.

Evidence: https://github.com/Vinayk393/toolcrib/actions/runs/52922419259 — backend, frontend, and e2e jobs all succeeded. The following documentation commit changes only README/docs and does not change the tested application.

## Backend

Command: `cd backend && ./mvnw --batch-mode test`.

Observed job output:

```text
PASS: 30 domain checks
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0 -- in com.toolcrib.DomainTest
[INFO] Tests run: 14, Failures: 0, Errors: 0, Skipped: 0 -- in com.toolcrib.ReservationConcurrencyIntegrationTest
[INFO] Tests run: 15, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

Elapsed-time fields have been omitted. Testcontainers used PostgreSQL 16. Passing assertions include:

- 12 synchronized callers: exactly 1 created booking, 11 named overlap conflicts, and 1 active row.
- Five booking/maintenance races: only the two valid serialized outcomes, with affected bookings explicitly flagged.
- Overdue unknown availability and physical pickup blocking until return.
- Pickup before start, exactly at start, and exactly at end.
- Half-open adjacency, overlapping ranges, cancellation and return releasing slots.
- Safe constraint-name mapping, unauthenticated/CSRF/RBAC/ownership rejection, and real session cookies.
- Maintenance resolution clearing conflicts and allowing pickup.
- Repeated demo seeding preserving the expected users, eight items, five bookings, overdue checkout, and printer maintenance.

The real-cookie CSRF test rebuilds the Spring context before running so security-test csrf() helpers cannot replace its actual cookie repository. Testcontainers is pinned to 1.21.4 consistently through the Spring Boot dependency property to support the runner's Docker version.

## Frontend

Command: `cd frontend && npm ci && npm run lint && npm run typecheck && npm run build`.

All commands succeeded on Node 22. The genuine npm lockfile is committed. This is a compiled Next.js production build with TypeScript and lint validation, not only a static source inspection.

## Full-stack smoke and browsers

Commands:

```sh
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 300
cd frontend
npm ci
npx playwright install --with-deps chromium
npm run test:e2e
```

Compose built the frontend/backend images and reported PostgreSQL, backend, and frontend healthy. The browser job used Ubuntu 24.04, matching the pinned browser tooling.

Observed Playwright result: **4 passed (12.4s)**.

| Viewport | Scenario | Result |
| --- | --- | --- |
| Desktop 1280×800 | Reserve → organizer pickup → member return | Passed |
| Desktop 1280×800 | Inline overlap recovery; overdue recovery hidden | Passed |
| Mobile 390×844 | Reserve → organizer pickup → member return | Passed |
| Mobile 390×844 | Inline overlap recovery; overdue recovery hidden | Passed |

The scenarios also assert no horizontal document overflow. Traces/screenshots are configured for failures; the report is available as a workflow artifact. The demo stack was shut down and its test volume removed at the end of the job.

## Limits

The Codex sandbox itself could not run these dependency-based checks: javac/Maven/Docker were missing and dependency downloads were blocked. XML/JSON/YAML, shell syntax, npm lock consistency, lock coverage, and whitespace checks ran there. CI results above supply the external execution evidence.

No real organizer pilot, adoption measurement, production deployment, load capacity benchmark, or accessibility audit is claimed. Passing the covered scenarios does not prove behavior under every failure mode.
