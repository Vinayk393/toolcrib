"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { api, type User } from "@/lib/api";
import ToolcribLogo from "./ToolcribLogo";

type SessionCtx = {
  user: User | null;
  ready: boolean;
  loginDemo: (role: "member" | "organizer") => Promise<void>;
  refreshUser: () => Promise<void>;
};

const Context = createContext<SessionCtx>({
  user: null,
  ready: false,
  loginDemo: async () => {},
  refreshUser: async () => {},
});

export const useUser = () => useContext(Context).user;
export const useSession = () => useContext(Context);

export default function Session({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const publicPage = path === "/" || path === "/login" || path === "/register";

  async function refreshUser() {
    try {
      const u = await api<User>("/auth/me");
      setUser(u);
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }

  useEffect(() => {
    let active = true;
    api<User>("/auth/me")
      .then(u => {
        if (active) {
          setUser(u);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setReady(true);
          if (!publicPage) router.replace("/login");
        }
      });
    return () => {
      active = false;
    };
  }, [path, publicPage, router]);

  async function loginDemo(role: "member" | "organizer") {
    const email = role === "organizer" ? "organizer@demo.local" : "member@demo.local";
    const password = role === "organizer" ? "DemoOrg!2026" : "DemoMember!2026";
    await api("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: email, password }).toString(),
    });
    await refreshUser();
    router.refresh();
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/");
      router.refresh();
    } catch {
      window.alert("Sign out failed. Please try again.");
    }
  }

  const isOrganizer = Boolean(user?.roles.includes("ROLE_ORGANIZER"));

  return (
    <Context.Provider value={{ user, ready, loginDemo, refreshUser }}>
      <header className="topbar">
        <Link className="brand" href="/">
          <ToolcribLogo /> Toolcrib
        </Link>
        <nav aria-label="Main navigation">
          <Link aria-current={path === "/" ? "page" : undefined} href="/">
            Equipment
          </Link>
          {user && (
            <Link aria-current={path === "/my-reservations" ? "page" : undefined} href="/my-reservations">
              My reservations
            </Link>
          )}
          {isOrganizer && (
            <Link aria-current={path === "/organizer" ? "page" : undefined} href="/organizer">
              Organizer
            </Link>
          )}
        </nav>
        <div className="topbar-right">
          {user ? (
            <>
              <span className={`role-badge ${isOrganizer ? "organizer" : ""}`}>
                {isOrganizer ? "Organizer" : "Member"}
              </span>
              <button className="quiet" onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login">
              <button type="button" className="quiet">
                Sign in
              </button>
            </Link>
          )}
        </div>
      </header>
      {publicPage ? (
        children
      ) : ready && user ? (
        children
      ) : (
        <main className="page">
          <p role="status" className="muted">
            Loading…
          </p>
        </main>
      )}
    </Context.Provider>
  );
}
