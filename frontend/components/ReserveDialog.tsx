"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, localInput, type Equipment } from "@/lib/api";
export default function ReserveDialog({ item, initial, close, saved }: { item: Equipment; initial?: Date; close: () => void; saved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [start, setStart] = useState(localInput(initial ?? new Date()));
  const [end, setEnd] = useState(localInput(new Date((initial ?? new Date()).getTime() + 3600000)));
  const [error, setError] = useState<Error | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null); setBusy(true); const form = new FormData(e.currentTarget);
    try { await api("/reservations", { method: "POST", body: JSON.stringify({ equipmentId: item.id, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString(), purpose: form.get("purpose") }) }); saved(); close(); }
    catch (e) { setError(e instanceof Error ? e : new Error("Please try again.")); } finally { setBusy(false); }
  }
  const recovery = error instanceof ApiError ? error.nextAvailableAt : undefined;
  const overdue = item.overdue || (error instanceof ApiError && error.overdue);
  function tryNext() {
    if (!recovery) return;
    const duration = Math.max(60000, new Date(end).getTime() - new Date(start).getTime());
    setStart(localInput(new Date(recovery))); setEnd(localInput(new Date(new Date(recovery).getTime() + duration))); setError(null);
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="reserve-title"><div className="row between"><p className="eyebrow mono">{item.assetTag}</p><button type="button" onClick={close} aria-label="Close reservation">Close</button></div><h2 id="reserve-title">Reserve {item.name}</h2><p className="small muted">Times use your local timezone. Maximum loan: {item.maxLoanHours} hours.</p>
    <form onSubmit={submit}><label>Start<input aria-label="Start" type="datetime-local" value={start} onChange={e => setStart(e.target.value)} required /></label><label>End<input aria-label="End" type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} required /></label><label>Purpose<input name="purpose" maxLength={240} placeholder="What are you working on?" /></label>
    {error && <div role="alert" className="error"><p>{error.message}</p>{overdue && <p>Overdue — return pending</p>}{!overdue && recovery && <button type="button" onClick={tryNext}>Try next available time</button>}</div>}
    {overdue && !error && <p className="warning">Overdue — return pending. A future reservation does not guarantee physical pickup until the item is returned.</p>}
    <button className="primary" disabled={busy}>{busy ? "Reserving…" : "Confirm reservation"}</button></form></dialog>;
}
