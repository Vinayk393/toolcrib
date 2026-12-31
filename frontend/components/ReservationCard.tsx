"use client";
import { api, stamp, overdueDuration, type Reservation } from "@/lib/api";
import { useState } from "react";
export default function ReservationCard({ row, refresh, organizer = false }: { row: Reservation; refresh: () => void; organizer?: boolean }) {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function action(name: string) {
    setBusy(true); setError("");
    try { await api(`${name === "pickup" ? "/organizer" : ""}/reservations/${row.id}/${name}`, { method: "POST" }); refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Please try again."); } finally { setBusy(false); }
  }
  return <article className={`reservation-card status-${row.overdue ? "overdue" : row.status.toLowerCase()}`} data-testid="reservation-card"><div className="row between"><span className="mono asset">{row.assetTag}</span><span className="status-label">{row.overdue ? overdueDuration(row.overdueMinutes) : row.status.replaceAll("_", " ")}</span></div><h3>{row.equipmentName}</h3><p className="mono small">{stamp(row.startAt)} → {stamp(row.endAt)}</p>{row.purpose && <p>{row.purpose}</p>}{row.borrower && <p className="small">{row.borrower.displayName} · {row.borrower.email}</p>}
    {row.maintenanceConflict && <p className="maintenance warning">Maintenance conflict — contact the organizer before pickup.</p>}
    <div className="row">{row.status === "CHECKED_OUT" && <button disabled={busy} onClick={() => action("return")}>Return</button>}{row.status === "CONFIRMED" && (organizer ? <button disabled={busy} className="primary" onClick={() => action("pickup")}>Mark picked up</button> : <button disabled={busy} onClick={() => action("cancel")}>Cancel reservation</button>)}{row.status === "CONFIRMED" && organizer && <button disabled={busy} onClick={() => action("cancel")}>Cancel reservation</button>}</div>
    {error && <p role="alert" className="error">{error}</p>}
  </article>;
}
