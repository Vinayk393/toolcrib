"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type Reservation } from "@/lib/api";
import ReservationCard from "@/components/ReservationCard";
export default function MyReservations() {
  const [rows, setRows] = useState<Reservation[]>([]), [error, setError] = useState(""); const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => { try { setRows(await api<Reservation[]>("/reservations/mine")); setError(""); setLoaded(true); } catch (e) { setError(e instanceof Error ? e.message : "Could not load reservations."); } }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return <main className="page"><p className="eyebrow">YOUR EQUIPMENT LEDGER</p><h1>My reservations</h1><p className="muted">From the first booking to the final handoff.</p>{error && <p role="alert" className="error">{error} <button onClick={() => void refresh()}>Retry</button></p>}{!loaded && !error && <p role="status">Loading reservations…</p>}
    {[["Active checkouts", "CHECKED_OUT"], ["Upcoming & awaiting pickup", "CONFIRMED"], ["History", "history"]].map(([title, status]) => { const group = rows.filter(r => status === "history" ? ["RETURNED", "CANCELLED"].includes(r.status) : r.status === status); return <section className="reservation-section" key={status}><h2>{title}</h2><div className="card-grid">{group.map(row => <ReservationCard key={row.id} row={row} refresh={() => void refresh()}/>)}</div>{loaded && !group.length && <p className="empty">Nothing here yet.</p>}</section>; })}</main>;
}
