"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "@/lib/admin/client";
import { addDays } from "@/lib/time";
import { cn, inr } from "@/lib/utils";
import { Alert } from "@/components/ui/field";
import { Spinner } from "@/components/ui/button";
import { ArrowLeftIcon, ArrowRightIcon, PhoneIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/admin/shell";
import { BookingDrawer } from "@/components/admin/booking-drawer";

export type TodayRow = {
  id: string;
  code: string;
  startAt: string;
  endAt: string;
  status: string;
  source: string;
  due: number;
  paid: boolean;
  passDay: number | null;
  name: string;
  phone: string;
  court: string;
};

const tz = "Asia/Kolkata";
const time = new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit" });
const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
const fmtTime = (iso: string) => time.format(new Date(iso)).replace(":00", "").toUpperCase();
const dayTitle = (date: string, today: string) =>
  date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : longDay.format(new Date(`${date}T12:00:00+05:30`));

type Pending = { id: string; action: string } | null;

/** Today's bookings as a simple list with the three things staff do all day: collect, played, no-show. */
export function TodayBoard({ date, today, rows, role }: { date: string; today: string; rows: TodayRow[]; role: "OWNER" | "STAFF" }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  // Changes shown straight away, before the server has answered.
  const [local, setLocal] = useState<Record<string, Partial<TodayRow>>>({});
  const [pending, setPending] = useState<Pending>(null);
  const [collecting, setCollecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => setLocal({}), [rows]);
  // New online bookings appear without a manual reload.
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible" && !drawer) startRefresh(() => router.refresh());
    }, 60_000);
    return () => clearInterval(t);
  }, [router, drawer]);

  const list = useMemo(() => rows.map((r) => ({ ...r, ...local[r.id] })), [rows, local]);
  const toCollect = list.filter((r) => r.status === "CONFIRMED" && !r.paid).reduce((s, r) => s + r.due, 0);
  const active = list.filter((r) => r.status !== "PENDING_PAYMENT");

  const act = async (r: TodayRow, action: string, change: Partial<TodayRow>, extra: Record<string, unknown> = {}, message = "Saved") => {
    setError(null);
    setDone(null);
    setPending({ id: r.id, action });
    setLocal((l) => ({ ...l, [r.id]: { ...l[r.id], ...change } }));
    setCollecting(null);
    try {
      await adminApi(`/api/admin/bookings/${r.id}`, { method: "POST", json: { action, ...extra } });
      setDone(`${r.name}: ${message}`);
      startRefresh(() => router.refresh());
    } catch (e) {
      setLocal((l) => {
        const n = { ...l };
        delete n[r.id];
        return n;
      });
      setError(`${r.name}: ${(e as Error).message}`);
    } finally {
      setPending(null);
    }
  };

  const go = (d: string) => router.push(d === today ? "/admin" : `/admin?date=${d}`);

  return (
    <div data-testid="today-board">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight sm:text-3xl">{dayTitle(date, today)}</h1>
          {dayTitle(date, today) !== longDay.format(new Date(`${date}T12:00:00+05:30`)) && <p className="text-[15px] text-muted">{longDay.format(new Date(`${date}T12:00:00+05:30`))}</p>}
        </div>
        <Link href={`/admin/walk-in${date === today ? "" : `?date=${date}`}`} className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[15px] font-bold text-white hover:bg-brand-deep">
          + New booking
        </Link>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <button type="button" onClick={() => go(addDays(date, -1))} aria-label="Previous day" className="hidden size-11 shrink-0 place-items-center sm:grid rounded-full border border-line bg-surface">
          <ArrowLeftIcon className="size-5" />
        </button>
        <div className="flex min-w-0 flex-1 gap-2">
          {[today, addDays(today, 1)].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => go(d)}
              aria-pressed={d === date}
              className={cn("min-h-11 shrink-0 rounded-full px-4 text-sm font-bold", d === date ? "bg-ink text-white" : "border border-line bg-surface")}
            >
              {d === today ? "Today" : "Tomorrow"}
            </button>
          ))}
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && go(e.target.value)}
            aria-label="Pick a day"
            className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-3 text-sm font-semibold sm:max-w-44 sm:flex-none"
          />
        </div>
        <button type="button" onClick={() => go(addDays(date, 1))} aria-label="Next day" className="hidden size-11 shrink-0 place-items-center sm:grid rounded-full border border-line bg-surface">
          <ArrowRightIcon className="size-5" />
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">Bookings</p>
          <p className="font-display text-3xl font-bold" data-testid="today-count">{active.length}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">To collect at the venue</p>
          <p className={cn("font-display text-3xl font-bold", toCollect ? "text-warn" : "text-good")}>{toCollect ? inr(toCollect) : "All paid"}</p>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <Link href={`/admin/schedule?date=${date}`} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline md:min-h-0">
          See it as a timeline
        </Link>
        <span className="flex items-center gap-2 text-muted" aria-live="polite">{refreshing && <><Spinner className="size-3.5" /> Updating</>}</span>
      </div>

      {error && <Alert className="mb-3">{error}</Alert>}
      {done && <Alert tone="success" className="mb-3">{done}</Alert>}

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <p className="text-lg font-semibold">No bookings for this day</p>
          <p className="mt-1 text-muted">When someone books, it shows up here.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const started = new Date(r.startAt).getTime() <= now;
            const busy = pending?.id === r.id;
            const canCollect = r.status === "CONFIRMED" && !r.paid && r.due > 0;
            const isOpen = collecting === r.id;
            const faded = r.status === "NO_SHOW" || r.status === "PENDING_PAYMENT";
            return (
              <li key={r.id} data-testid="today-row" data-booking-id={r.id} className={cn("rounded-2xl border border-line bg-surface p-4", faded && "opacity-75")}>
                <div className="flex items-start gap-4">
                  <div className="w-20 shrink-0">
                    <p className="font-display text-lg font-bold leading-tight">{fmtTime(r.startAt)}</p>
                    <p className="text-sm text-muted">to {fmtTime(r.endAt)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[17px] font-bold">{r.name}</p>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-[15px] text-muted">
                      {r.court}
                      {r.passDay ? ` · Monthly pass, day ${r.passDay}` : r.source !== "ONLINE" ? ` · ${r.source === "WALK_IN" ? "walk-in" : "phone"}` : ""}
                    </p>
                    <a href={`tel:${r.phone}`} className="mt-0.5 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand md:min-h-0">
                      <PhoneIcon className="size-4" />
                      {r.phone.replace(/^\+91/, "")}
                    </a>
                  </div>
                  <div className="shrink-0 text-right">
                    {r.status === "PENDING_PAYMENT" ? null : r.paid || r.due === 0 ? (
                      <p className="font-bold text-good">Paid</p>
                    ) : (
                      <>
                        <p className="font-display text-lg font-bold text-warn">{inr(r.due)}</p>
                        <p className="text-xs text-muted">to collect</p>
                      </>
                    )}
                  </div>
                </div>

                {isOpen ? (
                  <div className="mt-3 rounded-xl bg-surface-low p-3">
                    <p className="mb-2 text-sm font-semibold">How did they pay {inr(r.due)}?</p>
                    <div className="grid grid-cols-3 gap-2 sm:max-w-md">
                      {(["CASH", "UPI", "CARD"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => act(r, "balance_paid", { paid: true }, { mode: m }, `${inr(r.due)} received`)}
                          className="min-h-12 rounded-xl bg-brand text-[15px] font-bold text-white hover:bg-brand-deep"
                        >
                          {m === "CASH" ? "Cash" : m === "UPI" ? "UPI" : "Card"}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => setCollecting(null)} className="mt-2 min-h-11 w-full text-sm font-semibold text-muted">
                      Not now
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canCollect && (
                      <button type="button" disabled={busy} onClick={() => setCollecting(r.id)} className="min-h-12 flex-1 rounded-full bg-brand px-6 text-[15px] font-bold text-white hover:bg-brand-deep disabled:opacity-60 sm:flex-none">
                        Collect {inr(r.due)}
                      </button>
                    )}
                    {r.status === "CONFIRMED" && started && (
                      <>
                        <button type="button" disabled={busy} onClick={() => act(r, "complete", { status: "COMPLETED" }, {}, "marked as played")} className="min-h-12 flex-1 rounded-full border border-line bg-surface px-6 text-[15px] font-bold disabled:opacity-60 sm:flex-none">
                          {busy && pending?.action === "complete" ? <Spinner /> : "Played"}
                        </button>
                        <button type="button" disabled={busy} onClick={() => act(r, "no_show", { status: "NO_SHOW" }, {}, "marked as no-show")} className="min-h-12 flex-1 rounded-full border border-line bg-surface px-6 text-[15px] font-bold disabled:opacity-60 sm:flex-none">
                          {busy && pending?.action === "no_show" ? <Spinner /> : "No-show"}
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => setDrawer(r.id)} className="min-h-12 rounded-full px-4 text-[15px] font-semibold text-brand hover:bg-surface-low">
                      More
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <BookingDrawer
        id={drawer}
        role={role}
        onClose={() => {
          setDrawer(null);
          startRefresh(() => router.refresh());
        }}
      />
    </div>
  );
}
