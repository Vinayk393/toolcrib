import { appendFileSync } from "node:fs";

const result = {};
try {
  const origin = new URL(process.env.BACKEND_INTERNAL_URL);
  if (origin.protocol !== "https:" || origin.pathname !== "/") throw new Error("Use a public HTTPS backend origin without a path");
  const health = await fetch(`${origin.origin}/api/v1/health`, { signal: AbortSignal.timeout(30000), cache: "no-store" });
  result.healthHttp = health.status;
  if (!health.ok) throw new Error(`Health returned HTTP ${health.status}`);
  const state = await health.json(); result.healthStatus = state.status;
  if (state.status !== "ok") throw new Error("Health did not report ok");
  const catalog = await fetch(`${origin.origin}/api/v1/equipment`, { signal: AbortSignal.timeout(30000), cache: "no-store" });
  result.catalogHttp = catalog.status;
  if (!catalog.ok) throw new Error(`Public catalog returned HTTP ${catalog.status}`);
  const items = await catalog.json();
  if (!Array.isArray(items) || !items.length) throw new Error("Public catalog is not a populated array");
  result.equipmentCount = items.length;
  result.result = "passed";
} catch (error) {
  result.result = "failed";
  result.error = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
}
const summary = JSON.stringify(result);
console.log(summary);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `summary=${summary}\n`);
