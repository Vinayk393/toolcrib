# Verification record

## Current public-preview and visual reservation picker

[Passing full-stack run](https://github.com/Vinayk393/toolcrib/actions/runs/52926530375), application commit `766fbf876571e2a4244f3765d0d1608f2883c220`:

| Check | Observed result |
| --- | --- |
| Maven with PostgreSQL 16 Testcontainers | 15 tests; 0 failures, errors, or skipped tests |
| Pure domain checks | 30 assertions passed |
| Frontend | npm ci, ESLint, TypeScript, Next.js production build passed |
| Compose | Configuration valid; PostgreSQL, backend, frontend built and healthy |
| Playwright desktop + mobile | 6 passed (13.6s) |

Passing backend assertions include exactly 1 × 201 and 11 × 409 RESERVATION_OVERLAP with 1 active row in the 12-thread race; five serialized booking/maintenance races; overdue null availability and physical checkout blocking; pickup boundaries; half-open ranges and released slots; real SQL constraint mapping; session/CSRF/RBAC/ownership; maintenance resolution; idempotent demo setup; and public-calendar borrower privacy.

The real-cookie CSRF test isolates its Spring context from csrf() test fixtures. Testcontainers 1.21.4 is selected consistently through the Spring Boot property for current Docker compatibility.

The six browser cases are the following three scenarios in each viewport (1280×800 desktop and 390×844 mobile):

1. Reserve through the visual picker → organizer pickup → member return.
2. Inline overlap feedback/recovery → overdue recovery suppression.
3. Public schedule → one-click member demo.

The scenarios also assert no horizontal document overflow. The updated selectors exercise day/duration/time radio controls and scope form sign-in independently of the header CTA. The CI demo database is isolated from the live Railway service.

## Actual hosted verification

Frontend: **https://toolcrib-gilt.vercel.app/**

Backend: **https://backend-production-276da582.up.railway.app**

[Railway check](https://github.com/Vinayk393/toolcrib/actions/runs/52926530347):

```json
{"healthHttp":200,"healthStatus":"ok","catalogHttp":200,"equipmentCount":8,"result":"passed"}
```

[Live Vercel check](https://github.com/Vinayk393/toolcrib/actions/runs/52927016959):

```json
{"frontendHttp":200,"thumbnailHttp":200,"healthHttp":200,"catalogHttp":200,"equipmentCount":8,"loginHttp":200,"sessionCookieSecure":true,"sessionHttp":200,"logoutHttp":200,"afterLogoutHttp":401,"result":"passed"}
```

The hosted check additionally asserts the session cookie is HttpOnly and the authenticated role is MEMBER. It refreshes the actual CSRF cookie, signs in through Vercel, verifies the retained session, signs out with a fresh CSRF token, and verifies 401 afterward. It does not modify hosted equipment or reservations. It verifies the published thumbnail as image/png.

The owner completed the Vercel project import; the agent prepared the deployment source and verified the resulting host. No deployment through the admin-disabled Vercel connector is claimed.

## Reproduce

```sh
(cd backend && ./mvnw --batch-mode test)
(cd frontend && npm ci && npm run lint && npm run typecheck && npm run build)
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 300
(cd frontend && npx playwright install --with-deps chromium && npm run test:e2e)
BACKEND_INTERNAL_URL=https://backend-production-276da582.up.railway.app node scripts/check-hosted-backend.mjs
(cd frontend && SITE_URL=https://toolcrib-gilt.vercel.app node scripts/check-hosted-demo.mjs)
```

The browser job uses Ubuntu 24.04, compatible with its pinned browser version. Workflow artifacts contain reports and failure traces/screenshots. CI shuts down its demo stack and removes its database volume after verification.

## Scope

The sandbox lacks javac, Maven, Docker, and downloaded frontend dependencies; compile/build/container/browser checks ran in Actions. Sandbox checks included XML/JSON/YAML, shell/Node syntax, dependency-lock consistency, equipment lock coverage, and five native-Node Next-config cases (local, HTTPS Vercel, missing origin, localhost rejection, wrong API-path rejection).

[Initial implementation baseline](https://github.com/Vinayk393/toolcrib/actions/runs/52922419259) passed 15 backend tests and 4 browser cases at 09cc9df; the current six-case result above supersedes that browser count.

No real-group pilot, production load benchmark, adoption measurement, or full accessibility audit is claimed. CI verifies the covered workflows, not every possible failure mode.
