# Deploy Toolcrib to Vercel

The Next.js frontend deploys to Vercel. The existing Java/Spring Boot process and PostgreSQL remain on their own host. This keeps the tested backend and database guarantees intact. Do not replace the API with browser-local demo data or point Vercel at localhost.

## Backend prerequisite

Use the actual public HTTPS **origin** of the hosted Spring Boot service, without `/api` or `/api/v1`. Verify it before importing the frontend:

```sh
curl --fail https://backend-production-276da582.up.railway.app/api/v1/health
curl --fail https://backend-production-276da582.up.railway.app/api/v1/equipment
```

This Railway origin was supplied by the project owner. The read-only hosted-backend workflow verifies its actual health/catalog responses. Health should return `{"status":"ok"}`; equipment should return the public catalog. The backend needs its existing PostgreSQL connection and Flyway migrations. For the synthetic recruiter demo, activate `SPRING_PROFILES_ACTIVE=demo`. Set `SESSION_COOKIE_SECURE=true` on the HTTPS deployment, including when using the demo profile. If the host terminates TLS before the Java process, set `SERVER_FORWARD_HEADERS_STRATEGY=framework` using the host's trusted ingress. Session state is in memory: use one backend replica or configure shared session storage/stickiness. Do not put database credentials in frontend variables.

## Supplied backend setting

```text
BACKEND_INTERNAL_URL=https://backend-production-276da582.up.railway.app
```

The owner configured this value in Vercel. The resulting live frontend is https://toolcrib-gilt.vercel.app/. Its public API proxy and HTTPS session flow were verified.

From an authenticated Vercel CLI, the prepared frontend can also be published with:

```sh
cd frontend
npx vercel deploy --prod --build-env BACKEND_INTERNAL_URL=https://backend-production-276da582.up.railway.app --env BACKEND_INTERNAL_URL=https://backend-production-276da582.up.railway.app
```

The CLI may prompt you to sign in/link a project. Use the existing Toolcrib repository/project and the frontend directory, rather than creating another Git repository. Never paste a Vercel access token into chat. The caller must have Vercel account access; committing configuration does not publish the site.

## Vercel import

1. Import `Vinayk393/toolcrib` into your own Vercel account/team.
2. Set **Root Directory** to `frontend` and select **Next.js**. Use Node 22, `npm ci`, and `npm run build`. Leave the Output Directory override unset.
3. Set **BACKEND_INTERNAL_URL** to the verified HTTPS backend origin for Production and any Preview environment you intend to exercise. It is a server-side build setting; do not add a NEXT_PUBLIC prefix.
4. Deploy. Vercel has to resolve API rewrites during the build, so redeploy after changing the backend origin.
5. Once Vercel assigns the real hostname, optionally set **NEXT_PUBLIC_SITE_URL** to that frontend origin and redeploy for canonical social metadata. Never use a guessed project URL in the profile README.

The checked-in `frontend/vercel.json` supplies build/install defaults. `next.config.ts` uses Vercel's native Next.js deployment while retaining standalone output for Docker. It rejects missing/insecure/local backend settings on Vercel, proxies `/api/*` to Spring, and marks API responses no-store. Cookies and CSRF stay on the frontend origin; no cross-origin browser API calls or CORS exception are needed.

## Verify the hosted deployment

At the actual Vercel URL:

- Load the public equipment schedule while signed out; catalog/calendar must load.
- Try as Member, reserve a free current slot, and view My reservations.
- In a separate browser session, Try as Organizer, pick up the item, then return it as the member.
- Exercise an overlapping booking, next-slot recovery, and the overdue recovery suppression.
- Confirm login/logout cookies and CSRF after traversing the HTTPS rewrite; a working local Docker demo alone does not verify this hosted path.

Run the existing browser tests against that actual host:

```sh
cd frontend
npm ci
npx playwright install --with-deps chromium
PLAYWRIGHT_BASE_URL=https://YOUR_ACTUAL_FRONTEND_HOST npm run test:e2e
```

Use a synthetic demo database: the E2E suite creates test equipment and reservations.

## Verified publication

- Frontend: **https://toolcrib-gilt.vercel.app/**
- Backend: **https://backend-production-276da582.up.railway.app**
- [Railway health/catalog check](https://github.com/Vinayk393/toolcrib/actions/runs/52926530347): HTTP 200, health ok, 8 catalog items.
- [Live Vercel check](https://github.com/Vinayk393/toolcrib/actions/runs/52927016959): frontend, thumbnail, health/catalog proxy, CSRF, demo login, session retention, and logout passed. The session cookie was Secure and HttpOnly; /auth/me returned 401 after logout.
- [Updated CI](https://github.com/Vinayk393/toolcrib/actions/runs/52926530375): 15 backend tests, frontend checks, healthy Compose stack, and 6 desktop/mobile browser scenarios passed.

The owner performed the Vercel account import/deployment; the agent prepared source and verified the deployed site through Actions. Hosted verification read the catalog and used only an ephemeral demo login/logout session; it did not mutate live equipment or bookings. The full handoff and conflict workflows ran against the isolated CI demo database.

The thumbnail is a branded product illustration, not a captured application screenshot. The GitHub Featured Projects card now links to the verified live frontend.
