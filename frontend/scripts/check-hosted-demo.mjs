import { request } from "@playwright/test";
import { appendFileSync } from "node:fs";

const result = {};
let client;
let signedIn = false;
function check(condition, message) { if (!condition) throw new Error(message); }
async function token() {
  const response = await client.get("/api/v1/auth/csrf");
  check(response.ok(), `CSRF HTTP ${response.status()}`);
  const cookie = (await client.storageState()).cookies.find(c => c.name === "XSRF-TOKEN");
  check(cookie, "CSRF cookie missing through Vercel proxy");
  return decodeURIComponent(cookie.value);
}
try {
  const origin = new URL(process.env.SITE_URL);
  check(origin.protocol === "https:" && origin.pathname === "/", "Use the HTTPS frontend origin");
  client = await request.newContext({ baseURL: origin.origin, timeout: 45000 });
  const page = await client.get("/"); result.frontendHttp = page.status();
  check(page.ok() && (await page.text()).includes("Toolcrib"), "Frontend did not return the Toolcrib page");
  const cover = await client.get("/toolcrib-cover.png"); result.thumbnailHttp = cover.status();
  check(cover.ok() && cover.headers()["content-type"]?.includes("image/png"), "Published thumbnail is unavailable");
  const health = await client.get("/api/v1/health"); result.healthHttp = health.status();
  check(health.ok() && (await health.json()).status === "ok", "Backend health proxy failed");
  const catalog = await client.get("/api/v1/equipment"); result.catalogHttp = catalog.status();
  check(catalog.ok(), "Public catalog proxy failed");
  const items = await catalog.json(); check(Array.isArray(items) && items.length > 0, "Catalog is empty");
  result.equipmentCount = items.length;
  const login = await client.post("/api/v1/auth/login", {
    headers: { "X-XSRF-TOKEN": await token() },
    form: { username: "member@demo.local", password: "DemoMember!2026" },
  });
  result.loginHttp = login.status(); check(login.ok(), "Demo member login failed through HTTPS proxy");
  signedIn = true;
  const state = await client.storageState();
  const sessionCookie = state.cookies.find(c => c.name === "JSESSIONID");
  check(sessionCookie?.httpOnly, "HttpOnly session cookie missing");
  result.sessionCookieSecure = sessionCookie.secure;
  const me = await client.get("/api/v1/auth/me"); result.sessionHttp = me.status();
  check(me.ok() && (await me.json()).roles.includes("ROLE_MEMBER"), "Authenticated session was not retained");
  const logout = await client.post("/api/v1/auth/logout", { headers: { "X-XSRF-TOKEN": await token() } });
  result.logoutHttp = logout.status(); check(logout.ok(), "Logout failed through HTTPS proxy"); signedIn = false;
  const after = await client.get("/api/v1/auth/me"); result.afterLogoutHttp = after.status();
  check(after.status() === 401, "Logout did not invalidate the session");
  result.result = "passed";
} catch (error) {
  result.result = "failed"; result.error = error instanceof Error ? error.message : String(error); process.exitCode = 1;
} finally {
  if (signedIn && client) {
    try { await client.post("/api/v1/auth/logout", { headers: { "X-XSRF-TOKEN": await token() } }); }
    catch { /* Best-effort cleanup of this synthetic demo session only. */ }
  }
  if (client) await client.dispose();
}
const summary = JSON.stringify(result);
console.log(summary);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `summary=${summary}\n`);
