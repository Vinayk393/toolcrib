"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { useSession } from "./Session";

export default function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const { refreshUser, loginDemo } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const email = String(data.get("email"));
      const password = String(data.get("password"));
      if (register) {
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({ email, password, displayName: data.get("name") }),
        });
      }
      await api("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: email, password }).toString(),
      });
      await refreshUser();
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function quickDemo(role: "member" | "organizer") {
    setBusy(true);
    setError("");
    try {
      await loginDemo(role);
      router.push("/");
      router.refresh();
    } catch {
      setError("Demo login failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>{register ? "Create an account" : "Sign in to Toolcrib"}</h1>
        <p className="muted">Reserve lab equipment and track pickups and returns.</p>

        <form onSubmit={submit}>
          {register && (
            <label>
              Name
              <input name="name" autoComplete="name" required maxLength={120} />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 12 : undefined}
              maxLength={72}
              required
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          </button>
        </form>

        <p>
          {register ? "Already have an account?" : "Need an account?"}{" "}
          <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create account"}</Link>
        </p>

        <aside className="demo-note">
          <strong>Try the demo instantly</strong>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => void quickDemo("member")}>
              Continue as Member
            </button>
            <button type="button" disabled={busy} onClick={() => void quickDemo("organizer")}>
              Continue as Organizer
            </button>
          </div>
          <span className="small muted">Or browse <Link href="/">the schedule</Link> without signing in.</span>
        </aside>
      </section>
    </main>
  );
}
