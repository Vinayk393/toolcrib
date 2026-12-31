"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Clock, CheckCircle2 } from "lucide-react";
import { api, ApiError, type Equipment } from "@/lib/api";

const DURATIONS = [
  { label: "30m", minutes: 30 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
  { label: "4h", minutes: 240 },
];

function startOfLocalDay(d: Date) {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function nextQuarterHour(base: Date) {
  const d = new Date(base);
  const mins = d.getMinutes();
  const add = mins % 15 === 0 ? 0 : 15 - (mins % 15);
  d.setMinutes(mins + add, 0, 0);
  return d;
}

function dateInputValue(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function ReserveDialog({
  item,
  initial,
  close,
  saved,
}: {
  item: Equipment;
  initial?: Date;
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const baseStart = useMemo(() => nextQuarterHour(initial ?? new Date()), [initial]);
  const [selectedDay, setSelectedDay] = useState<Date>(() => startOfLocalDay(baseStart));
  const [startMinutes, setStartMinutes] = useState<number>(() => baseStart.getHours() * 60 + baseStart.getMinutes());
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  const now = new Date();
  const days = useMemo(() => {
    const today = startOfLocalDay(new Date());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      return d;
    });
  }, []);

  // Generate 30-minute time slots from 07:00 to 22:00 (plus keep any custom selected slot visible)
  const slots = useMemo(() => {
    const list: number[] = [];
    for (let m = 7 * 60; m <= 22 * 60; m += 30) list.push(m);
    if (!list.includes(startMinutes)) {
      list.push(startMinutes);
      list.sort((a, b) => a - b);
    }
    return list;
  }, [startMinutes]);

  const startDate = useMemo(() => {
    const d = new Date(selectedDay);
    d.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0);
    return d;
  }, [selectedDay, startMinutes]);

  const endDate = useMemo(() => new Date(startDate.getTime() + durationMinutes * 60000), [startDate, durationMinutes]);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function pickCustomDate(value: string) {
    if (!value) return;
    const [y, m, d] = value.split("-").map(Number);
    if (!y || !m || !d) return;
    setSelectedDay(new Date(y, m - 1, d, 0, 0, 0, 0));
    setError(null);
  }

  function pickNow() {
    const rounded = new Date(Date.now());
    rounded.setSeconds(0, 0);
    setSelectedDay(startOfLocalDay(rounded));
    setStartMinutes(rounded.getHours() * 60 + rounded.getMinutes());
    setError(null);
  }

  function formatSlot(mins: number) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const temp = new Date();
    temp.setHours(h, m, 0, 0);
    return temp.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  const recovery = error instanceof ApiError ? error.nextAvailableAt : undefined;
  const overdue = item.overdue || (error instanceof ApiError && error.overdue);

  function tryNext() {
    if (!recovery) return;
    const next = new Date(recovery);
    setSelectedDay(startOfLocalDay(next));
    setStartMinutes(next.getHours() * 60 + next.getMinutes());
    setError(null);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/reservations", {
        method: "POST",
        body: JSON.stringify({
          equipmentId: item.id,
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
          purpose: purpose.trim(),
        }),
      });
      saved();
      close();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const maxMinutes = item.maxLoanHours * 60;
  const summaryDate = startDate.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  const summaryTime = `${startDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} – ${endDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  const durationLabel =
    durationMinutes >= 60
      ? `${durationMinutes / 60} ${durationMinutes === 60 ? "hr" : "hrs"}`
      : `${durationMinutes} min`;

  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="reserve-title" className="reserve-dialog">
      <div className="row between" style={{ marginBottom: 4 }}>
        <span className="mono asset">{item.assetTag}</span>
        <button type="button" className="quiet" onClick={close} aria-label="Close reservation">
          Close
        </button>
      </div>
      <h2 id="reserve-title">Reserve {item.name}</h2>
      <p className="small muted" style={{ marginBottom: 14 }}>
        Pick a day, duration, and start time. Max loan: {item.maxLoanHours} hours.
      </p>

      <form onSubmit={submit} className="reserve-form">
        {/* Step 1: Date strip */}
        <div className="picker-section">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="picker-label">
              <CalendarDays size={14} /> Choose date
            </span>
            <input
              type="date"
              aria-label="Choose another date"
              className="date-inline"
              value={dateInputValue(selectedDay)}
              min={dateInputValue(new Date())}
              onChange={e => pickCustomDate(e.target.value)}
            />
          </div>
          <div className="day-strip" role="radiogroup" aria-label="Day">
            {days.map((d, i) => {
              const active = sameDay(d, selectedDay);
              const weekday = i === 0 ? "Today" : d.toLocaleDateString([], { weekday: "short" });
              return (
                <button
                  key={dateInputValue(d)}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`day-chip ${active ? "active" : ""}`}
                  onClick={() => {
                    setSelectedDay(d);
                    setError(null);
                  }}
                >
                  <span className="day-chip-label">{weekday}</span>
                  <span className="day-chip-num">{d.getDate()}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Duration */}
        <div className="picker-section">
          <span className="picker-label" style={{ marginBottom: 8 }}>
            <Clock size={14} /> How long?
          </span>
          <div className="duration-strip" role="radiogroup" aria-label="Duration">
            {DURATIONS.map(opt => {
              const active = durationMinutes === opt.minutes;
              const disabled = opt.minutes > maxMinutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  className={`pill-chip ${active ? "active" : ""}`}
                  onClick={() => {
                    setDurationMinutes(opt.minutes);
                    setError(null);
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Start time grid */}
        <div className="picker-section">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="picker-label">Start time</span>
            {sameDay(selectedDay, now) && (
              <button type="button" className="link-btn" onClick={pickNow}>
                Start now
              </button>
            )}
          </div>
          <div className="slot-grid" role="radiogroup" aria-label="Start time">
            {slots.map(m => {
              const slotDate = new Date(selectedDay);
              slotDate.setHours(Math.floor(m / 60), m % 60, 0, 0);
              const isPast = slotDate.getTime() < now.getTime() - 5 * 60000;
              const active = startMinutes === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isPast}
                  className={`time-chip ${active ? "active" : ""}`}
                  onClick={() => {
                    setStartMinutes(m);
                    setError(null);
                  }}
                >
                  {formatSlot(m)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional purpose */}
        <label style={{ marginBottom: 4 }}>
          <span>
            Purpose <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
          </span>
          <input
            name="purpose"
            maxLength={240}
            value={purpose}
            onChange={e => setPurpose(e.target.value)}
            placeholder="e.g., Robotics lab demo or photography shoot"
          />
        </label>

        {/* Live selection summary */}
        <div className="selection-summary">
          <CheckCircle2 size={16} />
          <span>
            <strong>{summaryDate}</strong> · {summaryTime} ({durationLabel})
          </span>
        </div>

        {error && (
          <div role="alert" className="error">
            <p>{error.message}</p>
            {overdue && <p>Overdue — return pending</p>}
            {!overdue && recovery && (
              <button type="button" onClick={tryNext} style={{ marginTop: 6 }}>
                Try next available time
              </button>
            )}
          </div>
        )}

        {overdue && !error && (
          <p className="warning">
            Overdue — return pending. Physical pickup is blocked until the current borrower returns this item.
          </p>
        )}

        <button className="primary" style={{ width: "100%", minHeight: 42 }} disabled={busy}>
          {busy ? "Reserving…" : "Confirm reservation"}
        </button>
      </form>
    </dialog>
  );
}
