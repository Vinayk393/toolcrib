import type { NextConfig } from "next";

const configuredBackend = process.env.BACKEND_INTERNAL_URL?.trim();
if (process.env.VERCEL && !configuredBackend) {
  throw new Error("Set BACKEND_INTERNAL_URL in Vercel to the public HTTPS Spring Boot origin before building.");
}
const backend = new URL(configuredBackend || "http://localhost:8080");
if (!['http:', 'https:'].includes(backend.protocol) || backend.username || backend.password || backend.search || backend.hash || backend.pathname !== '/') {
  throw new Error("BACKEND_INTERNAL_URL must be an HTTP(S) origin, without credentials, query, or /api path.");
}
if (process.env.VERCEL && (backend.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(backend.hostname))) {
  throw new Error("Vercel requires a publicly reachable HTTPS backend; localhost cannot reach your computer.");
}
const config: NextConfig = {
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend.origin}/api/:path*` }];
  },
  async headers() {
    return [{ source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] }];
  },
};
export default config;
