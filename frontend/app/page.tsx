"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CircuitBoard, Wrench, Mic, ChevronLeft, ChevronRight } from "lucide-react";
import { api, stamp, type Equipment, type Calendar, type Reservation } from "@/lib/api";
import { useQuery } from "@/lib/useQuery";
import { useSession } from "@/components/Session";
import ReserveDialog from "@/components/ReserveDialog";
import ReservationCard from "@/components/ReservationCard";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function weekStart(date: Date) {
  const d = new Date(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d;
}

function categoryIcon(category: string) {
  return category === "Photography"
    ? Camera
    : category === "Audio"
      ? Mic
      : category === "Electronics" || category === "Computing"
        ? CircuitBoard
        : Wrench;
}

export default function EquipmentPage() {
  const { user, loginDemo } = useSession();
  const [selectedId, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [week, setWeek] = useState(() => weekStart(new Date()));
  const [now, setNow] = useState(() => new Date());
  const [modal, setModal] = useState<{ item: Equipment; start?: Date } | null>(null);
  const [authBusy, setAuthBusy] = useState<"member" | "organizer" | null>(null);
  const [authError, setAuthError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    const end = new Date(week);
    end.setDate(end.getDate() + 7);
    const minePromise = user ? api<Reservation[]>("/reservations/mine").catch(() => []) : Promise.resolve<Reservation[]>([]);
    return Promise.all([
      api<Equipment[]>("/equipment"),
      api<Calendar>(`/calendar?start=${encodeURIComponent(week.toISOString())}&end=${encodeURIComponent(end.toISOString())}`),
      minePromise,
    ]);
  }, [week, user]);

  const { data, error, loaded, refresh } = useQuery(load);
  const items = data?.[0] ?? [];
  const calendar = data?.[1] ?? { reservations: [], maintenance: [] };
  const mine = data?.[2] ?? [];

  const firstAvailable = items.find(e => !e.overdue && !e.inMaintenance && !e.checkedOut) ?? items[0];
  const selected = selectedId || firstAvailable?.id || "";

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Scroll the week calendar to 8:00 AM on first load so daytime slots are visible immediately
  useEffect(() => {
    if (scrollRef.current && scrollRef.current.scrollTop === 0) {
      scrollRef.current.scrollTop = 8 * 48;
    }
  }, [loaded]);

  async function tryDemo(role: "member" | "organizer") {
    setAuthBusy(role);
    setAuthError("");
    try {
      await loginDemo(role);
    } catch {
      setAuthError("Could not start demo session. Please try again.");
    } finally {
      setAuthBusy(null);
    }
  }

  function openReserve(target: { item: Equipment; start?: Date }) {
    if (!user) {
      void tryDemo("member").then(() => setModal(target));
      return;
    }
    setModal(target);
  }

  const visible = items.filter(
    e =>
      `${e.name} ${e.assetTag}`.toLowerCase().includes(search.toLowerCase()) &&
      (!category || e.category === category)
  );
  const item = items.find(e => e.id === selected);
  const days = DAYS.map((name, i) => {
    const date = new Date(week);
    date.setDate(date.getDate() + i);
    return { name, date };
  });

  function moveWeek(amount: number) {
    const d = new Date(week);
    d.setDate(d.getDate() + amount * 7);
    setWeek(d);
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <h1>Equipment schedule</h1>
          <p className="muted">Pick an item to see when it’s free, then click any open time slot to reserve it.</p>
        </div>
        <span className="small muted">{items.length} items</span>
      </div>

      {!user && (
        <div className="demo-banner" role="region" aria-label="Demo access">
          <span>
            <strong>Public preview:</strong> Browse availability freely, or jump in with one click to test booking and checkouts.
          </span>
          <div className="row">
            <button type="button" className="primary" disabled={authBusy !== null} onClick={() => void tryDemo("member")}>
              {authBusy === "member" ? "Opening…" : "Try as Member"}
            </button>
            <button type="button" disabled={authBusy !== null} onClick={() => void tryDemo("organizer")}>
              {authBusy === "organizer" ? "Opening…" : "Try as Organizer"}
            </button>
          </div>
          {authError && <p className="error" style={{ width: "100%", margin: 0 }}>{authError}</p>}
        </div>
      )}

      <div className="steps-bar" aria-label="How it works">
        <span className="step-item">
          <span className="step-num">1</span> Pick an item on the left
        </span>
        <span className="muted">→</span>
        <span className="step-item">
          <span className="step-num">2</span> Reserve a free time slot
        </span>
        <span className="muted">→</span>
        <span className="step-item">
          <span className="step-num">3</span> Organizer marks pickup &amp; you return it
        </span>
      </div>

      {error && (
        <p role="alert" className="error">
          {error} <button onClick={() => void refresh()}>Retry</button>
        </p>
      )}
      {!loaded && !error && <p role="status" className="muted">Loading equipment schedule…</p>}

      <div className="workspace">
        <aside className="equipment-sidebar">
          <div className="filters">
            <label>
              Search
              <input
                type="search"
                placeholder="Name or tag (e.g. CAM-01)"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </label>
            <label>
              Category
              <select value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {Array.from(new Set(items.map(e => e.category))).map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="equipment-list">
            {visible.map(e => {
              const Icon = categoryIcon(e.category);
              return (
                <article
                  key={e.id}
                  data-testid="equipment-card"
                  className={`equipment-card ${selected === e.id ? "selected" : ""}`}
                >
                  <button className="equipment-select" onClick={() => setSelected(e.id)}>
                    <span className="icon-tile">
                      <Icon size={17} />
                    </span>
                    <span>
                      <span className="mono asset">{e.assetTag}</span>
                      <strong>{e.name}</strong>
                    </span>
                  </button>
                  <p className={e.overdue ? "overdue-text" : "availability"}>
                    <span className={`dot ${e.overdue ? "red" : e.checkedOut || e.inMaintenance ? "amber" : ""}`} />
                    {e.overdue
                      ? "Overdue — return pending"
                      : e.inMaintenance
                        ? "In maintenance"
                        : e.checkedOut
                          ? "Checked out"
                          : "Available"}
                  </p>
                  {!e.overdue && (
                    <p className="small muted" style={{ margin: 0 }}>
                      {e.nextAvailableAt ? `Next free: ${stamp(e.nextAvailableAt)}` : "No 1h slot in next 14 days"}
                    </p>
                  )}
                  <button
                    className="mobile-only primary"
                    onClick={() =>
                      openReserve({
                        item: e,
                        start: e.nextAvailableAt ? new Date(e.nextAvailableAt) : undefined,
                      })
                    }
                  >
                    Reserve
                  </button>
                  <div className="mobile-only">
                    {mine
                      .filter(b => b.equipmentId === e.id && b.status === "CHECKED_OUT")
                      .map(b => (
                        <ReservationCard key={b.id} row={b} refresh={() => void refresh()} />
                      ))}
                  </div>
                </article>
              );
            })}
            {loaded && !visible.length && <p className="empty">No equipment matches your search.</p>}
          </div>
        </aside>

        <section className="calendar-panel" aria-label="Weekly equipment availability">
          <div className="calendar-toolbar">
            <div>
              <p className="mono asset">{item?.assetTag ?? "Select item"}</p>
              <h2>{item?.name ?? "Weekly schedule"}</h2>
            </div>
            {item && (
              <button className="primary" onClick={() => openReserve({ item })}>
                Reserve
              </button>
            )}
          </div>

          <div className="week-toolbar">
            <div className="row">
              <button aria-label="Previous week" onClick={() => moveWeek(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button onClick={() => setWeek(weekStart(new Date()))}>Today</button>
              <button aria-label="Next week" onClick={() => moveWeek(1)}>
                <ChevronRight size={16} />
              </button>
              <span className="small muted" style={{ marginLeft: 4 }} suppressHydrationWarning>
                Week of {week.toLocaleDateString()}
              </span>
            </div>
            <div className="legend">
              <span className="status-confirmed">Reserved</span>
              <span className="status-checked_out">Checked out</span>
              <span className="status-overdue">Overdue</span>
              <span className="maintenance">Maintenance</span>
            </div>
          </div>

          {item?.overdue && (
            <p className="overdue-banner">
              <strong>Overdue — return pending.</strong> Availability is unknown until this item is physically returned.
            </p>
          )}
          <p className="calendar-help">Local time · Click any open hour to reserve it.</p>

          <div className="calendar-scroll" ref={scrollRef}>
            <div className="calendar">
              <div className="day-heading">TIME</div>
              {days.map(d => {
                const isToday = d.date.toDateString() === now.toDateString();
                return (
                  <div className={`day-heading ${isToday ? "today" : ""}`} key={d.name} suppressHydrationWarning>
                    {d.name} <span suppressHydrationWarning>{d.date.getDate()}</span>
                  </div>
                );
              })}
              <div className="time-labels">
                {Array.from({ length: 24 }, (_, h) => (
                  <span key={h}>{String(h).padStart(2, "0")}:00</span>
                ))}
              </div>
              {days.map(({ name, date }) => {
                const end = new Date(date);
                end.setDate(end.getDate() + 1);
                const isToday = date.toDateString() === now.toDateString();
                const bookings = calendar.reservations.filter(
                  b => b.equipmentId === selected && new Date(b.startAt) < end && new Date(b.endAt) > date
                );
                const maintenance = calendar.maintenance.filter(
                  m => m.equipmentId === selected && new Date(m.startAt) < end && new Date(m.endAt) > date
                );

                function position(start: string, finish: string) {
                  const from = new Date(start) < date ? 0 : new Date(start).getHours() * 60 + new Date(start).getMinutes();
                  const until =
                    new Date(finish) >= end ? 1440 : new Date(finish).getHours() * 60 + new Date(finish).getMinutes();
                  return {
                    top: `${(from / 1440) * 100}%`,
                    height: `${(Math.max(until - from, 28) / 1440) * 100}%`,
                  };
                }

                return (
                  <div className="day-column" key={name}>
                    {Array.from({ length: 24 }, (_, hour) => {
                      const slot = new Date(date);
                      slot.setHours(hour);
                      return (
                        <button
                          className="hour-slot"
                          key={hour}
                          disabled={!item || slot.getTime() < now.getTime()}
                          aria-label={`Reserve ${name} ${hour}:00`}
                          onClick={() => item && openReserve({ item, start: slot })}
                        />
                      );
                    })}
                    {bookings.map(b => (
                      <div
                        key={b.id}
                        style={position(b.startAt, b.endAt)}
                        className={`calendar-event status-${b.overdue ? "overdue" : b.status.toLowerCase()}`}
                      >
                        <strong>
                          {b.overdue
                            ? "Overdue"
                            : b.mine
                              ? "Your booking"
                              : b.status === "CHECKED_OUT"
                                ? "Checked out"
                                : "Reserved"}
                        </strong>
                        <span className="mono">
                          {new Date(b.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {b.maintenanceConflict && <span>Maintenance conflict</span>}
                      </div>
                    ))}
                    {maintenance.map(m => (
                      <div key={m.id} style={position(m.startAt, m.endAt)} className="calendar-event maintenance">
                        <strong>Maintenance</strong>
                        <span>{m.reason}</span>
                      </div>
                    ))}
                    {isToday && (
                      <div
                        aria-label="Current time"
                        className="now-line"
                        style={{ top: `${((now.getHours() * 60 + now.getMinutes()) / 1440) * 100}%` }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {modal && (
        <ReserveDialog
          item={modal.item}
          initial={modal.start}
          close={() => setModal(null)}
          saved={() => void refresh()}
        />
      )}
    </main>
  );
}
