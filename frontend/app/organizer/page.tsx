"use client";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@/components/Session";
import ReservationCard from "@/components/ReservationCard";
import { api, localInput, stamp, type Equipment, type Maintenance, type Reservation } from "@/lib/api";
export default function Organizer() {
  const [defaults] = useState(() => ({ start: localInput(new Date()), end: localInput(new Date(new Date().getTime() + 3600000)) }));
  const user = useUser(); const allowed = user?.roles.includes("ROLE_ORGANIZER");
  const [pickups, setPickups] = useState<Reservation[]>([]), [overdue, setOverdue] = useState<Reservation[]>([]), [maintenance, setMaintenance] = useState<Maintenance[]>([]), [items, setItems] = useState<Equipment[]>([]);
  const [affected, setAffected] = useState<Reservation[] | null>(null), [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    if (!allowed) return;
    try { const [p, o, m, e] = await Promise.all([api<Reservation[]>("/organizer/pickups"), api<Reservation[]>("/organizer/overdue"), api<Maintenance[]>("/maintenance"), api<Equipment[]>("/equipment")]); setPickups(p); setOverdue(o); setMaintenance(m); setItems(e); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load organizer ledger."); }
  }, [allowed]);
  useEffect(() => { void refresh(); }, [refresh]);
  async function createMaintenance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError(""); setAffected(null);
    try { const result = await api<{ affectedReservations: Reservation[] }>("/maintenance", { method: "POST", body: JSON.stringify({ equipmentId: data.get("equipment"), startAt: new Date(String(data.get("start"))).toISOString(), endAt: new Date(String(data.get("end"))).toISOString(), reason: data.get("reason") }) }); setAffected(result.affectedReservations); form.reset(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Please try again."); } finally { setBusy(false); }
  }
  async function resolve(id: string) { try { await api(`/maintenance/${id}/resolve`, { method: "POST" }); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Please try again."); } }
  if (!allowed) return <main className="page"><h1>Organizer access required</h1><p>Sign in with an organizer account to manage the lab.</p></main>;
  return <main className="page"><p className="eyebrow">LAB OPERATIONS / HANDOFFS</p><h1>Organizer ledger</h1><p className="muted">Keep the handoffs visible. Clear the exceptions.</p>{error && <p className="error" role="alert">{error}</p>}
    <section className="reservation-section"><h2>Pickups</h2><div className="card-grid">{pickups.map(row => <ReservationCard key={row.id} row={row} organizer refresh={() => void refresh()}/>)}</div>{!pickups.length && <p className="empty">No pending pickups.</p>}</section>
    <section className="reservation-section"><h2>Overdue returns</h2><div className="card-grid">{overdue.map(row => <ReservationCard key={row.id} row={row} organizer refresh={() => void refresh()}/>)}</div>{!overdue.length && <p className="empty">No overdue returns.</p>}</section>
    <section className="reservation-section"><h2>Maintenance</h2><div className="maintenance-grid"><form className="panel" onSubmit={createMaintenance}><h3>Block an item for maintenance</h3><label>Equipment<select name="equipment" required>{items.map(e => <option key={e.id} value={e.id}>{e.assetTag} · {e.name}</option>)}</select></label><label>Maintenance start<input name="start" type="datetime-local" defaultValue={defaults.start} required /></label><label>Maintenance end<input name="end" type="datetime-local" defaultValue={defaults.end} required /></label><label>Reason<input name="reason" maxLength={500} required /></label><button className="primary" disabled={busy}>Create maintenance window</button><p className="small muted">Existing bookings are preserved and flagged for your attention.</p></form>
    <div>{maintenance.map(m => <article className="panel maintenance" key={m.id}><span className="mono asset">{m.assetTag}</span><h3>{m.reason}</h3><p className="mono small">{stamp(m.startAt)} → {stamp(m.endAt)}</p><button onClick={() => void resolve(m.id)}>Resolve maintenance</button></article>)}</div></div>
    {affected !== null && <aside className="affected-panel" role="status"><h3>Affected reservations ({affected.length})</h3><p>{affected.length ? "Contact these borrowers to arrange another item, or cancel their booking. Pickup is blocked while the conflict remains." : "No existing active reservations overlap this window."}</p><div className="card-grid">{affected.map(r => <ReservationCard key={r.id} row={r} organizer refresh={() => { setAffected(null); void refresh(); }}/>)}</div></aside>}</section>
  </main>;
}
