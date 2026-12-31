"use client";
import { useCallback, useEffect, useState } from "react";
import { Camera, CircuitBoard, Wrench, Mic, ChevronLeft, ChevronRight } from "lucide-react";
import { api, stamp, type Equipment, type Calendar, type Reservation } from "@/lib/api";
import ReserveDialog from "@/components/ReserveDialog";
import ReservationCard from "@/components/ReservationCard";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function weekStart(date: Date) { const d = new Date(date); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0); return d; }
function categoryIcon(category: string) { return category === "Photography" ? Camera : category === "Audio" ? Mic : category === "Electronics" || category === "Computing" ? CircuitBoard : Wrench; }
export default function EquipmentPage() {
  const [items, setItems] = useState<Equipment[]>([]), [selected, setSelected] = useState<string>("");
  const [calendar, setCalendar] = useState<Calendar>({ reservations: [], maintenance: [] });
  const [mine, setMine] = useState<Reservation[]>([]); const [search, setSearch] = useState(""); const [category, setCategory] = useState("");
  const [week, setWeek] = useState(() => weekStart(new Date())); const [now, setNow] = useState(() => new Date());
  const [modal, setModal] = useState<{ item: Equipment; start?: Date } | null>(null); const [error, setError] = useState(""); const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const end = new Date(week); end.setDate(end.getDate() + 7);
      const [equipment, slots, reservations] = await Promise.all([api<Equipment[]>("/equipment"), api<Calendar>(`/calendar?start=${encodeURIComponent(week.toISOString())}&end=${encodeURIComponent(end.toISOString())}`), api<Reservation[]>("/reservations/mine")]);
      setItems(equipment); setCalendar(slots); setMine(reservations); setSelected(old => old || equipment[0]?.id || ""); setError(""); setLoaded(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load equipment."); }
  }, [week]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);
  const visible = items.filter(e => `${e.name} ${e.assetTag}`.toLowerCase().includes(search.toLowerCase()) && (!category || e.category === category));
  const item = items.find(e => e.id === selected); const days = DAYS.map((name, i) => { const date = new Date(week); date.setDate(date.getDate() + i); return { name, date }; });
  function moveWeek(amount: number) { const d = new Date(week); d.setDate(d.getDate() + amount * 7); setWeek(d); }
  return <main className="page"><div className="page-heading"><div><p className="eyebrow">LAB OPERATIONS / EQUIPMENT</p><h1>A place for every tool.</h1><p className="muted">Check the ledger, reserve a slot, and keep the next person moving.</p></div><span className="ledger-label mono">{items.length} ITEMS IN THE CRIB</span></div>
    {error && <p role="alert" className="error">{error} <button onClick={() => void refresh()}>Retry</button></p>}{!loaded && !error && <p role="status">Loading the equipment ledger…</p>}
    <div className="workspace"><aside className="equipment-sidebar"><div className="filters"><label>Find equipment<input type="search" placeholder="Search name or asset tag" value={search} onChange={e => setSearch(e.target.value)} /></label><label>Category<select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{Array.from(new Set(items.map(e => e.category))).map(c => <option key={c}>{c}</option>)}</select></label></div>
      <div className="equipment-list">{visible.map(e => { const Icon = categoryIcon(e.category); return <article key={e.id} data-testid="equipment-card" className={`equipment-card ${selected === e.id ? "selected" : ""}`}>
        <button className="equipment-select" onClick={() => setSelected(e.id)}><span className="icon-tile"><Icon size={17}/></span><span><span className="mono asset">{e.assetTag}</span><strong>{e.name}</strong></span></button>
        <p className={e.overdue ? "overdue-text" : "availability"}><span className={`dot ${e.overdue ? "red" : e.checkedOut || e.inMaintenance ? "amber" : ""}`} />{e.overdue ? "Overdue — return pending" : e.inMaintenance ? "In maintenance" : e.checkedOut ? "Checked out" : "Available to reserve"}</p>
        {!e.overdue && <p className="mono small muted">{e.nextAvailableAt ? `Next 1h slot: ${stamp(e.nextAvailableAt)}` : "No 1h slot within 14 days"}</p>}
        <button className="mobile-only" onClick={() => setModal({ item: e, start: e.nextAvailableAt ? new Date(e.nextAvailableAt) : undefined })}>Reserve</button>
        <div className="mobile-only">{mine.filter(b => b.equipmentId === e.id && b.status === "CHECKED_OUT").map(b => <ReservationCard key={b.id} row={b} refresh={() => void refresh()}/>)}</div>
      </article>; })}{loaded && !visible.length && <p className="empty">No equipment matches your search.</p>}</div>
    </aside><section className="calendar-panel" aria-label="Weekly equipment availability"><div className="calendar-toolbar"><div><p className="mono asset">{item?.assetTag ?? "SELECT EQUIPMENT"}</p><h2>{item?.name ?? "Weekly ledger"}</h2></div>{item && <button className="primary" onClick={() => setModal({ item })}>Reserve</button>}</div><div className="row week-toolbar"><button aria-label="Previous week" onClick={() => moveWeek(-1)}><ChevronLeft size={16}/></button><button onClick={() => setWeek(weekStart(new Date()))}>Today</button><button aria-label="Next week" onClick={() => moveWeek(1)}><ChevronRight size={16}/></button><span className="mono small">Week of {week.toLocaleDateString()}</span></div>
      {item?.overdue && <p className="overdue-banner">Overdue — return pending. Availability is unknown until this item is physically returned.</p>}
      <p className="small muted calendar-help">Local time · select an open hour to reserve · tinted blocks are booked.</p>
      <div className="calendar-scroll"><div className="calendar"><div className="day-heading">TIME</div>{days.map(d => <div className="day-heading" key={d.name}>{d.name} <span className="mono">{d.date.getDate()}</span></div>)}
        <div className="time-labels">{Array.from({ length: 24 }, (_, h) => <span key={h}>{String(h).padStart(2, "0")}:00</span>)}</div>
        {days.map(({ name, date }) => { const end = new Date(date); end.setDate(end.getDate() + 1); const isToday = date.toDateString() === now.toDateString();
          const bookings = calendar.reservations.filter(b => b.equipmentId === selected && new Date(b.startAt) < end && new Date(b.endAt) > date);
          const maintenance = calendar.maintenance.filter(m => m.equipmentId === selected && new Date(m.startAt) < end && new Date(m.endAt) > date);
          function position(start: string, finish: string) { const from = new Date(start) < date ? 0 : new Date(start).getHours() * 60 + new Date(start).getMinutes(); const until = new Date(finish) >= end ? 1440 : new Date(finish).getHours() * 60 + new Date(finish).getMinutes(); return { top: `${from / 1440 * 100}%`, height: `${Math.max(until - from, 20) / 1440 * 100}%` }; }
          return <div className="day-column" key={name}>{Array.from({ length: 24 }, (_, hour) => { const slot = new Date(date); slot.setHours(hour); return <button className="hour-slot" key={hour} disabled={!item || slot.getTime() < now.getTime()} aria-label={`Reserve ${name} ${hour}:00`} onClick={() => item && setModal({ item, start: slot })}/>; })}
            {bookings.map(b => <div key={b.id} style={position(b.startAt, b.endAt)} className={`calendar-event status-${b.overdue ? "overdue" : b.status.toLowerCase()}`}><strong>{b.mine ? "Your reservation" : b.status.replaceAll("_", " ")}</strong><span className="mono">{new Date(b.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>{b.maintenanceConflict && <span>Maintenance conflict</span>}</div>)}
            {maintenance.map(m => <div key={m.id} style={position(m.startAt, m.endAt)} className="calendar-event maintenance"><strong>Maintenance</strong><span>{m.reason}</span></div>)}
            {isToday && <div aria-label="Current time" className="now-line" style={{ top: `${(now.getHours() * 60 + now.getMinutes()) / 1440 * 100}%` }}/>}</div>; })}
      </div></div><div className="legend"><span className="status-confirmed">Confirmed</span><span className="status-checked_out">Checked out</span><span className="status-overdue">Overdue</span><span className="maintenance">Maintenance</span></div>
    </section></div>{modal && <ReserveDialog item={modal.item} initial={modal.start} close={() => setModal(null)} saved={() => void refresh()}/>}</main>;
}
