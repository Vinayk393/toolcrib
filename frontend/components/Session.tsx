"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { api, type User } from "@/lib/api";
import ToolcribLogo from "./ToolcribLogo";
const Context = createContext<User | null>(null);
export const useUser = () => useContext(Context);
export default function Session({ children }: { children: React.ReactNode }) {
  const path = usePathname(); const router = useRouter();
  const [user, setUser] = useState<User | null>(null); const [ready, setReady] = useState(false);
  const publicPage = path === "/login" || path === "/register";
  useEffect(() => {
    let active = true;
    api<User>("/auth/me").then(u => { if (active) { setUser(u); setReady(true); } }).catch(() => {
      if (active) { setUser(null); setReady(true); if (!publicPage) router.replace("/login"); }
    });
    return () => { active = false; };
  }, [path, publicPage, router]);
  async function logout() { try { await api("/auth/logout", { method: "POST" }); setUser(null); router.push("/login"); } catch { window.alert("Sign out failed. Please try again."); } }
  return <Context.Provider value={user}><header className="topbar"><Link className="brand" href="/"><ToolcribLogo /> Toolcrib <span className="brand-sub">EQUIPMENT LEDGER</span></Link>
    {user && <><nav aria-label="Main navigation"><Link aria-current={path === "/" ? "page" : undefined} href="/">Equipment</Link><Link aria-current={path === "/my-reservations" ? "page" : undefined} href="/my-reservations">My reservations</Link>{user.roles.includes("ROLE_ORGANIZER") && <Link aria-current={path === "/organizer" ? "page" : undefined} href="/organizer">Organizer</Link>}</nav><button className="quiet" onClick={logout}>Sign out</button></>}
  </header>{publicPage ? children : ready && user ? children : <main className="page"><p role="status">Checking your session…</p></main>}</Context.Provider>;
}
