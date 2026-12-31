"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
export default function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter(); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); const data = new FormData(event.currentTarget);
    try {
      const email = String(data.get("email")), password = String(data.get("password"));
      if (register) await api("/auth/register", { method: "POST", body: JSON.stringify({ email, password, displayName: data.get("name") }) });
      await api("/auth/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ username: email, password }).toString() });
      router.push("/"); router.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Please try again."); } finally { setBusy(false); }
  }
  return <main className="auth-page"><section className="auth-card"><p className="eyebrow">THE LAB, IN ORDER</p><h1>{register ? "Join your toolcrib" : "Welcome back"}</h1><p className="muted">Reserve a tool. Keep track of the handoff.</p>
    <form onSubmit={submit}>{register && <label>Name<input name="name" autoComplete="name" required maxLength={120}/></label>}<label>Email<input name="email" type="email" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={72} required /></label>
      {error && <p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button></form>
    <p>{register ? "Already a member?" : "New to the lab?"} <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create account"}</Link></p>
    <aside className="demo-note"><strong>Seeded demo only</strong><span className="mono">member@demo.local / DemoMember!2026</span><span className="mono">organizer@demo.local / DemoOrg!2026</span></aside>
  </section></main>;
}
