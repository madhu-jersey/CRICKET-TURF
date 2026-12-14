"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { siteConfig, type SportKey } from "@/config/site";
import { Button } from "@/components/ui/button";
import { Alert, Input } from "@/components/ui/field";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { CheckIcon } from "@/components/ui/icons";
import { chipClass } from "@/components/booking/chips";
import { FlowBar } from "@/components/booking/flow-bar";
import { TaskHeader } from "@/components/site/header";
import { useT } from "@/components/site/site-context";
import { OtpVerify } from "@/components/booking/otp-verify";
import { PaymentPanel } from "@/components/booking/payment-panel";
import { priceBreakdown } from "@/lib/pricing";
import { answerMatches, sameSelection, type GridAnswer, type GridSelection } from "@/lib/availability-client";
import { api, ApiError, cn, inr } from "@/lib/utils";
import type { HoldResponse } from "@/lib/booking/service";
import type { Slot } from "@/lib/booking/slots";

export type FormCourt = { id: string; name: string; sport: SportKey };
export type FormDate = { key: string; label: string; sub: string };
/** policy: one sentence generated from Settings by lib/policy (never hardcoded here). */
export type FormSettings = { advanceType: "FIXED" | "PERCENT"; advanceValue: number; policy: string; holdMinutes: number; offerPercent: number };

type State = {
  sport: SportKey | null;
  date: string | null;
  courtId: string | null;
  times: string[];
  step: 1 | 2;
  name: string;
  phone: string; // 10 digits
  optIn: boolean;
  terms: boolean;
  players: string;
  team: string;
  idempotencyKey: string;
  hold: HoldResponse | null;
  /** "6:00 PM – 8:00 PM · 2 hrs" of the held slot, so step 3 can show it after a reload. */
  heldTime?: string;
  /** Set when the server's amounts differ from what the grid showed (price edited meanwhile). [SEC-61] */
  priceChange?: { total: number; advance: number } | null;
};

const STORAGE_KEY = "bba-booking-form";
const MAX_HOURS = 4;
const PHONE_RE = /^[6-9]\d{9}$/;
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const PERIODS = [
  { key: "morning", label: "Morning", test: (h: number) => h < 12 },
  { key: "afternoon", label: "Afternoon", test: (h: number) => h >= 12 && h < 16 },
  { key: "evening", label: "Evening", test: (h: number) => h >= 16 && h < 19 },
  { key: "night", label: "Night", test: (h: number) => h >= 19 },
] as const;

const H2 = "font-display text-lg font-semibold leading-snug";

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const t = useT();
  return (
    <ol className="grid grid-cols-3 gap-2 pb-3 pt-1" aria-label="Booking steps">
      {["Slot", "Details", "Pay"].map((label, i) => {
        const n = i + 1;
        return (
          <li key={label} aria-current={n === step ? "step" : undefined} className={cn("border-t-4 pt-2 text-[13px]", n <= step ? "border-brand" : "border-surface-high", n === step ? "font-semibold text-ink" : "text-muted")}>
            {t(label)}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Booking in three short screens: 1. slot, 2. details (number checked by a code), 3. pay. The slot is
 * held on the server when step 2 is finished. A bar at the bottom always shows the price and the next
 * step. Prices/discounts shown before the hold are previews; the server recomputes everything.
 */
export function BookingForm({
  courts,
  dates,
  settings,
  initial,
}: {
  courts: FormCourt[];
  dates: FormDate[];
  settings: FormSettings;
  initial: { sport?: SportKey; courtId?: string; date?: string; time?: string };
}) {
  const courtsFor = useCallback((sp: SportKey | null) => courts.filter((c) => c.sport === sp), [courts]);

  const fresh = useCallback((): State => {
    const sport = initial.sport ?? "CRICKET";
    const sc = courtsFor(sport);
    const courtId = initial.courtId && sc.some((c) => c.id === initial.courtId) ? initial.courtId : sc[0]?.id ?? null;
    const date = initial.date && dates.some((d) => d.key === initial.date) ? initial.date : dates[0]?.key ?? null;
    return { sport, date, courtId, times: initial.time ? [initial.time] : [], step: 1, name: "", phone: "", optIn: true, terms: false, players: "", team: "", idempotencyKey: newKey(), hold: null };
  }, [courtsFor, dates, initial]);

  const [s, setS] = useState<State>(fresh);
  const [restored, setRestored] = useState(false);
  const update = (patch: Partial<State>) => setS((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as State) : null;
      const alive = !!saved?.hold?.holdExpiresAt && new Date(saved.hold.holdExpiresAt).getTime() > Date.now();
      // A link with a sport starts fresh, unless a slot is still held: then go back to paying for it.
      if (saved && (alive || !initial.sport)) {
        if (!alive) {
          // A new attempt needs a new key: the old one would keep answering "hold expired".
          if (saved.hold) saved.idempotencyKey = newKey();
          saved.hold = null;
        }
        if (!saved.date || !dates.some((d) => d.key === saved.date)) {
          saved.date = dates[0]?.key ?? null;
          saved.times = [];
        }
        setS({ ...fresh(), ...saved, step: saved.times?.length ? (saved.step ?? 1) : 1, terms: false });
      }
    } catch {
      /* storage unavailable */
    }
    setRestored(true);
  }, [dates, initial.sport, fresh]);

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, [s, restored]);

  const sportCourts = courtsFor(s.sport);
  const court = courts.find((c) => c.id === s.courtId) ?? null;
  const locked = !!s.hold;
  const step = locked ? 3 : s.step;
  const t = useT();

  // Every step starts at the top of the page.
  const shownStep = useRef<number>(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
  }, [step]);

  // ── Verified phone + offer ──
  const [verified, setVerified] = useState<{ phone: string; offerPercent: number; offerReason: string | null } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const refreshSession = useCallback(async () => {
    try {
      const r = await api<{ phone: string | null; offerPercent: number; offerReason: string | null }>("/api/session/phone");
      setVerified(r.phone ? { phone: r.phone, offerPercent: r.offerPercent, offerReason: r.offerReason } : null);
      return r;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => {
    void refreshSession().then((r) => {
      if (r?.phone) setS((prev) => (prev.phone ? prev : { ...prev, phone: r.phone!.replace(/^\+91/, "") }));
    });
  }, [refreshSession]);
  const phoneVerified = !!verified && verified.phone === `+91${s.phone}`;

  // ── Availability ──
  // The grid is stored with the court + date it was built for and drawn only while that is still the
  // selection, so a late answer for an earlier choice is never shown or tapped. While the matching
  // answer is on its way the loading placeholder shows. [SEC-67]
  const selection: GridSelection | null = s.courtId && s.date ? { courtId: s.courtId, date: s.date } : null;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const [grid, setGrid] = useState<(GridSelection & { slots: Slot[] }) | null>(null);
  const slots = grid && sameSelection(grid, selection) ? grid.slots : null;
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inFlight = useRef<(GridSelection & { ac: AbortController }) | null>(null);
  const loadRef = useRef<() => Promise<Slot[] | null>>(async () => null);

  const loadSlots = useCallback(async (): Promise<Slot[] | null> => {
    if (!s.courtId || !s.date) return null;
    const sent: GridSelection = { courtId: s.courtId, date: s.date };
    inFlight.current?.ac.abort(); // a newer request replaces any older one
    const ac = new AbortController();
    inFlight.current = { ...sent, ac };
    try {
      const r = await api<GridAnswer<Slot>>(`/api/availability?courtId=${encodeURIComponent(sent.courtId)}&date=${sent.date}`, { signal: ac.signal });
      if (!answerMatches(r, sent, selectionRef.current)) return null; // stale: for an earlier choice
      setGrid({ ...sent, slots: r.slots });
      setSlotsError(null);
      return r.slots;
    } catch (e) {
      if (e instanceof ApiError && e.code === "ABORTED") {
        // Never leave the grid stuck on "loading": if nothing newer is fetching the current
        // selection, fetch it now (a matching grid already shown stays on screen meanwhile).
        const cur = selectionRef.current;
        const newer = inFlight.current;
        if (cur && !(newer && newer.ac !== ac && sameSelection(newer, cur))) queueMicrotask(() => void loadRef.current());
        return null;
      }
      if (sameSelection(sent, selectionRef.current)) setSlotsError((e as Error).message);
      return null;
    } finally {
      if (inFlight.current?.ac === ac) inFlight.current = null;
    }
  }, [s.courtId, s.date]);
  loadRef.current = loadSlots;

  useEffect(() => {
    if (!s.courtId || !s.date || locked) return;
    setSlotsError(null);
    void loadSlots();
    const t = setInterval(() => void loadSlots(), 30_000);
    return () => clearInterval(t);
  }, [s.courtId, s.date, locked, loadSlots]);

  // A fresh answer for the current selection says the chosen time is no longer free. Selections are
  // cleared whenever the court or date changes, so this only fires for a slot picked from this very
  // grid. "Someone just booked" is reserved for a real SLOT_TAKEN from the server. [SEC-67]
  useEffect(() => {
    if (!slots || s.times.length === 0 || locked) return;
    const ok = s.times.filter((t) => slots.find((x) => x.time === t)?.state === "AVAILABLE");
    if (ok.length !== s.times.length) {
      update({ times: [], step: 1 });
      setNotice("That time is no longer free. Please choose another time.");
    }
  }, [slots]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = useMemo(() => (slots ?? []).filter((x) => s.times.includes(x.time)), [slots, s.times]);
  const offerPct = phoneVerified ? verified!.offerPercent : 0;
  const price = s.hold
    ? { subtotal: s.hold.subtotal, discount: s.hold.discount, total: s.hold.total, advance: s.hold.advance, balance: s.hold.balance }
    : priceBreakdown(selected.map((x) => x.price), settings, offerPct);
  const hrs = (n: number) => (n === 1 ? t("1 hr") : t("{n} hrs", { n }));
  const timeLabel = s.hold ? (s.heldTime ?? "") : selected.length ? `${selected[0].label} – ${selected[selected.length - 1].endLabel} · ${hrs(selected.length)}` : "";

  /** Tap = choose; tap the next or previous hour = play longer; tap either end again = remove it. */
  const tapSlot = (slot: Slot) => {
    if (!slots || locked) return;
    setNotice(null);
    const order = slots.map((x) => x.time);
    const i = order.indexOf(slot.time);
    const picked = s.times.map((x) => order.indexOf(x)).sort((a, b) => a - b);
    const [first, last] = [picked[0], picked[picked.length - 1]];
    if (i === first || i === last) return update({ times: s.times.filter((x) => x !== slot.time) });
    if (picked.length && (i === first - 1 || i === last + 1)) {
      if (picked.length < MAX_HOURS) return update({ times: [...s.times, slot.time].sort() });
      return setNotice(`You can book up to ${MAX_HOURS} hours at once. For longer, please call the venue.`);
    }
    update({ times: [slot.time] });
  };

  const visible = (slots ?? []).filter((slot) => slot.state !== "PAST");
  const anyFree = visible.some((x) => x.state === "AVAILABLE");

  // ── Fully booked day: find the next day with a free time on this court ──
  const dayIndex = dates.findIndex((d) => d.key === s.date);
  const [nextFree, setNextFree] = useState<(GridSelection & { day: string; open: number; first: string }) | null>(null);
  const isFull = !!slots && !anyFree;
  useEffect(() => {
    if (!isFull || !s.courtId || !s.date) return;
    const ac = new AbortController();
    const courtId = s.courtId;
    const date = s.date;
    void (async () => {
      for (const d of dates.slice(dayIndex + 1, dayIndex + 8)) {
        const r = await api<GridAnswer<Slot>>(`/api/availability?courtId=${encodeURIComponent(courtId)}&date=${d.key}`, { signal: ac.signal }).catch(() => null);
        if (!r || ac.signal.aborted) return;
        const open = r.slots.filter((x) => x.state === "AVAILABLE");
        if (open.length) return setNextFree({ courtId, date, day: d.key, open: open.length, first: open[0].label });
      }
    })();
    return () => ac.abort();
  }, [isFull, s.courtId, s.date, dates, dayIndex]);
  const suggestion = nextFree && sameSelection(nextFree, selection) ? nextFree : null;
  const dayName = (key: string | null) => {
    const d = dates.find((x) => x.key === key);
    return d ? (d.label === "Today" || d.label === "Tomorrow" ? t(d.label) : `${d.label} ${d.sub}`) : "";
  };

  // ── Details ──
  const nameOk = s.name.replace(/\s+/g, " ").trim().length >= 2 && s.name.trim().length <= 50;
  const phoneOk = PHONE_RE.test(s.phone);
  const [touched, setTouched] = useState({ name: false, phone: false });

  // ── Hold + pay ──
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What still stops step 2, with the field to jump to. */
  const missing = !nameOk
    ? { text: "Write your name to continue.", field: "name" }
    : !phoneVerified
      ? { text: "Please verify your mobile number to continue.", field: "phone" }
      : !s.terms
        ? { text: "Tick “I agree” to continue.", field: "terms" }
        : null;
  const [hint, setHint] = useState(false);

  const createHold = async () => {
    if (creating || !selected.length) return;
    if (missing) {
      setHint(true);
      if (missing.field === "phone" && phoneOk) setVerifying(true);
      else document.getElementById(missing.field)?.focus();
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const latest = await loadSlots();
      if (latest && !s.times.every((t) => latest.find((x) => x.time === t)?.state === "AVAILABLE")) {
        update({ times: [], step: 1 });
        setNotice("That time is no longer free. Please choose another time.");
        return;
      }
      const hold = await api<HoldResponse>("/api/bookings", {
        method: "POST",
        json: { courtId: s.courtId, date: s.date, times: s.times, name: s.name.replace(/\s+/g, " ").trim(), whatsappOptIn: s.optIn, acceptTerms: true, players: Number(s.players) || undefined, teamName: s.team.trim() || undefined, idempotencyKey: s.idempotencyKey },
      });
      if (hold.status === "CONFIRMED") {
        sessionStorage.removeItem(STORAGE_KEY);
        window.location.href = `/booking/${hold.bookingCode}?paid=1`;
        return;
      }
      // The server computes the price; if it differs from what this page showed (the owner changed a
      // price, or the offer no longer applies), say so and wait for the customer before paying. [SEC-61]
      const shown = { total: price.total, advance: price.advance };
      const changed = hold.total !== shown.total || hold.advance !== shown.advance;
      update({ hold, heldTime: timeLabel, priceChange: changed ? shown : null });
    } catch (e) {
      if (e instanceof ApiError && e.code === "SLOT_TAKEN") {
        update({ times: [], step: 1, idempotencyKey: newKey() });
        setNotice("Sorry — someone just booked that time. Please choose another time.");
        void loadSlots();
      } else if (e instanceof ApiError && e.code === "PHONE_NOT_VERIFIED") {
        setVerified(null);
        setError("Please verify your mobile number again.");
      } else if (e instanceof ApiError && e.code === "HOLD_EXPIRED") {
        update({ times: [], step: 1, idempotencyKey: newKey() });
        setNotice(e.message);
      } else setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const startOver = () => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setS((prev) => ({ ...fresh(), name: prev.name, phone: prev.phone, optIn: prev.optIn, sport: prev.sport, courtId: prev.courtId, date: prev.date, players: prev.players, team: prev.team }));
    setError(null);
    setHint(false);
  };

  const dateObj = dates.find((x) => x.key === s.date);
  const otherSport: SportKey = s.sport === "PICKLEBALL" ? "CRICKET" : "PICKLEBALL";
  const pickSport = (sp: SportKey) => {
    setNotice(null);
    update({ sport: sp, courtId: courtsFor(sp)[0]?.id ?? null, times: [] });
  };

  const summary = (
    <section aria-labelledby="h-summary">
      <h2 id="h-summary" className={H2}>{court?.name ?? (s.sport ? t(siteConfig.sports[s.sport].label) : "")}</h2>
      <p className="mt-1 tabular-nums text-muted">
        {dateObj ? `${dayName(dateObj.key)}${dateObj.label === "Today" || dateObj.label === "Tomorrow" ? `, ${dateObj.sub}` : ""}` : ""}
        <span className="block">{timeLabel}</span>
      </p>
      <dl className="mt-5 space-y-3 tabular-nums">
        <div className="flex justify-between gap-3"><dt className="text-muted">{t("Total slot fee")}</dt><dd>{inr(price.subtotal)}</dd></div>
        {price.discount > 0 && <div className="flex justify-between gap-3" data-testid="discount-line"><dt className="text-muted">{t("New customer offer")}</dt><dd>−{inr(price.discount)}</dd></div>}
        {price.discount > 0 && <div className="flex justify-between gap-3"><dt className="text-muted">{t("Total")}</dt><dd>{inr(price.total)}</dd></div>}
        <div className="flex justify-between gap-3"><dt className="text-muted">{t("Balance at venue")}</dt><dd>{inr(price.balance)}</dd></div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4 text-lg font-semibold"><dt>{t("Pay advance now")}</dt><dd className="text-2xl">{inr(price.advance)}</dd></div>
      </dl>
    </section>
  );

  return (
    <div>
      <TaskHeader title={t(step === 1 ? "Book a slot" : step === 2 ? "Your details" : "Pay advance")} onBack={step === 2 ? () => update({ step: 1 }) : undefined}>
        <Stepper step={step} />
      </TaskHeader>

      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-[18px] pb-36 pt-3">
        {step === 1 && (
          <>
            <div>
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t("Choose your court")}>
                {(["CRICKET", "PICKLEBALL"] as SportKey[]).map((sp) => {
                  const on = s.sport === sp;
                  return (
                    <button key={sp} type="button" role="radio" aria-checked={on} disabled={courtsFor(sp).length === 0} onClick={() => pickSport(sp)} className="tap group rounded-2xl text-left disabled:opacity-50">
                      <span className={cn("relative block h-32 overflow-hidden rounded-2xl transition sm:h-44", on ? "ring-4 ring-brand" : "group-hover:brightness-110")}>
                        <Image src={sp === "CRICKET" ? siteConfig.images.cricketCard : siteConfig.images.pickleballCard} alt="" fill sizes="(min-width: 672px) 330px, 50vw" className="object-cover" />
                        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0a1b3a]/85 to-transparent to-65%" />
                        <span className="absolute inset-x-3.5 bottom-3 text-[17px] font-semibold leading-tight text-white">{t(siteConfig.sports[sp].label)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {s.sport === "PICKLEBALL" && (
                <Link href="/pass" className="tap mt-2 inline-flex min-h-11 items-center text-[15px] text-muted underline decoration-line decoration-2 underline-offset-[6px] hover:text-ink">
                  {t("Play regularly? Get a pickleball monthly pass")}
                </Link>
              )}
            </div>

            <section aria-labelledby="h-date" className="card flex flex-col gap-4 p-[18px]">
              <h2 id="h-date" className={H2}>{t("Select date")}</h2>
              <ul className="no-scrollbar -mx-[18px] flex snap-x scroll-px-[18px] gap-2 overflow-x-auto px-[18px]">
                {dates.map((d) => {
                  const on = s.date === d.key;
                  return (
                    <li key={d.key} className="snap-start">
                      <button type="button" aria-pressed={on} onClick={() => { setNotice(null); update({ date: d.key, times: [] }); }} className={cn("tap flex min-h-[68px] min-w-[84px] flex-col items-center justify-center gap-1 rounded-lg border px-3 transition", on ? "border-coal bg-coal text-white" : "border-transparent bg-surface-low hover:border-coal")}>
                        <span className={cn("text-[13px]", on ? "text-white" : "text-muted")}>{t(d.label)}</span>
                        <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums">{d.sub}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {sportCourts.length > 1 && (
              <section aria-labelledby="h-court" className="card flex flex-col gap-4 p-[18px]">
                <h2 id="h-court" className={H2}>{t("Select court")}</h2>
                <div className="grid grid-cols-2 gap-2">
                  {sportCourts.map((c) => (
                    <button key={c.id} type="button" aria-pressed={s.courtId === c.id} onClick={() => { setNotice(null); update({ courtId: c.id, times: [] }); }} className={cn("tap min-h-12 rounded-lg border px-2 text-[15px] font-medium transition", s.courtId === c.id ? "border-coal bg-coal text-white" : "border-transparent bg-surface-low hover:border-coal")}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="h-time" className="card flex flex-col gap-5 p-[18px]">
              <div>
                <h2 id="h-time" className={H2}>{t("Select time")}</h2>
                <p className="mt-1 text-[15px] text-muted" data-testid="slot-grid-state" data-selection={selection ? `${selection.courtId}|${selection.date}` : ""} data-grid-for={slots && grid ? `${grid.courtId}|${grid.date}` : ""}>
                  {t("Tap back-to-back times to play longer.")}
                </p>
              </div>
              <div role="status" className="empty:hidden">{notice && <Alert tone="warn">{notice}</Alert>}</div>
              {slotsError && (
                <Alert>
                  {slotsError} <button type="button" className="underline" onClick={() => void loadSlots()}>{t("Try again")}</button>
                </Alert>
              )}
              {!slots && !slotsError && <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Array.from({ length: 12 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-surface-low" />)}</div>}

              {isFull && (
                <div className="flex flex-col items-start gap-3 rounded-lg bg-surface-low p-6" data-testid="no-free-times">
                  <p className="font-display text-xl font-semibold leading-tight">{t(visible.length ? "{day} is fully booked" : "No times left {day}", { day: dayName(s.date) })}</p>
                  {visible.length > 0 && <p className="text-muted">{t("All {sport} times on this day are taken.", { sport: s.sport ? t(siteConfig.sports[s.sport].label) : "" })}</p>}
                  {suggestion && (
                    <>
                      <p>{t("{day} has {n} open slots from {time}.", { day: dayName(suggestion.day), n: suggestion.open, time: suggestion.first })}</p>
                      <Button type="button" variant="primary" className="mt-2" onClick={() => update({ date: suggestion.day, times: [] })}>
                        {t("Check {day}", { day: dayName(suggestion.day) })}
                      </Button>
                    </>
                  )}
                  {courtsFor(otherSport).length > 0 && (
                    <button type="button" className="tap min-h-11 text-[13px] font-semibold text-ink underline" onClick={() => pickSport(otherSport)}>
                      {t("Or check {sport} for this day", { sport: t(siteConfig.sports[otherSport].label) })}
                    </button>
                  )}
                </div>
              )}

              {slots && anyFree && (
                <>
                  {PERIODS.map(({ key, label, test }) => {
                    const group = visible.filter((slot) => test(Number(slot.time.slice(0, 2))));
                    if (!group.length) return null;
                    return (
                      <div key={key}>
                        <p className="mb-2.5 text-[15px] font-medium">{t(label)}</p>
                        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label={t(label)}>
                          {group.map((slot) => {
                            const free = slot.state === "AVAILABLE";
                            const on = s.times.includes(slot.time);
                            return (
                              <li key={slot.time}>
                                <button
                                  type="button"
                                  onClick={() => tapSlot(slot)}
                                  disabled={!free}
                                  aria-pressed={free ? on : undefined}
                                  aria-label={free ? `${slot.label} to ${slot.endLabel}, ${inr(slot.price)}` : undefined}
                                  data-state={slot.state}
                                  data-fits={free}
                                  data-time={slot.time}
                                  className={chipClass(on ? "on" : free ? "free" : "off")}
                                >
                                  <span className={cn("text-[15px] font-medium tabular-nums", !free && "line-through decoration-1")}>{slot.label}</span>
                                  <span className={cn("mt-0.5 text-[13px] tabular-nums", free && !on && "text-muted", on && "text-white")}>{free ? inr(slot.price) : t(slot.state === "BOOKED" ? "Booked" : "Closed")}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </>
              )}
            </section>
          </>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-7">
            <div>
              <label htmlFor="name" className="mb-2 block text-[15px] font-medium">{t("Your name")}</label>
              <Input id="name" autoComplete="name" placeholder={t("e.g. Karthik Reddy")} value={s.name} maxLength={50} onChange={(e) => update({ name: e.target.value })} onBlur={() => setTouched((v) => ({ ...v, name: true }))} aria-invalid={touched.name && !nameOk} aria-describedby={touched.name && !nameOk ? "name-err" : undefined} />
              {touched.name && !nameOk && <p id="name-err" role="alert" className="mt-1.5 text-sm font-medium text-ember">{t("Please write your name.")}</p>}
            </div>

            <div>
              <label htmlFor="phone" className="mb-2 block text-[15px] font-medium">{t("Mobile number")}</label>
              <div className="flex">
                <span className="grid h-12 place-items-center rounded-l-lg border border-r-0 border-line bg-surface-low px-3.5 text-muted">+91</span>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder={t("10-digit mobile number")}
                  className="rounded-l-none tabular-nums"
                  value={s.phone}
                  maxLength={10}
                  onChange={(e) => {
                    update({ phone: e.target.value.replace(/\D/g, "").slice(0, 10) });
                    setVerifying(false);
                  }}
                  onBlur={() => setTouched((v) => ({ ...v, phone: true }))}
                  aria-invalid={touched.phone && !phoneOk}
                  aria-describedby="phone-hint"
                />
              </div>
              <p id="phone-hint" className="mt-1.5 text-[13px] text-muted">
                {touched.phone && !phoneOk && s.phone.length > 0 ? (
                  <span className="font-medium text-ember">{t("Please check the number — it should have 10 digits.")}</span>
                ) : phoneVerified ? null : (
                  t("We will send a 6-digit code to this number.")
                )}
              </p>

              {phoneVerified ? (
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-good" data-testid="phone-verified">
                  <CheckIcon className="size-5" strokeWidth={3} /> {t("Mobile number verified")}
                </p>
              ) : verifying ? (
                <div className="mt-4 rounded-lg bg-surface-low p-5">
                  <OtpVerify
                    key={s.phone}
                    target={{ phone: `+91${s.phone}` }}
                    onVerified={async () => {
                      await refreshSession();
                      setVerifying(false);
                    }}
                    onChangeNumber={() => {
                      setVerifying(false);
                      document.getElementById("phone")?.focus();
                    }}
                  />
                </div>
              ) : (
                <Button type="button" variant="dark" className="mt-3 w-full" disabled={!phoneOk} onClick={() => setVerifying(true)} data-testid="verify-phone">
                  {t("Send code to my mobile")}
                </Button>
              )}

              {settings.offerPercent > 0 && !phoneVerified && (
                <p className="mt-3 text-[15px] text-muted">{t("New player? {n}% off your first booking", { n: settings.offerPercent })}</p>
              )}
              {phoneVerified && settings.offerPercent > 0 && verified!.offerPercent === 0 && (verified!.offerReason === "DEVICE_USED" || verified!.offerReason === "RETURNING_NUMBER") && (
                <p className="mt-2 text-[15px] text-muted" data-testid="offer-not-eligible">
                  {verified!.offerReason === "DEVICE_USED"
                    ? "The new-customer offer has already been used on this phone. It's one offer per phone and per number."
                    : "Welcome back! The new-customer offer is only for a first booking."}
                </p>
              )}
              {phoneVerified && verified!.offerPercent > 0 && (
                <p className="mt-1 text-[15px] font-medium text-good" data-testid="offer-applied">
                  Welcome! You get {verified!.offerPercent}% off this booking.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 items-end gap-3">
              <div>
                <label htmlFor="players" className="mb-2 block text-[15px] font-medium">{t("Players (optional)")}</label>
                <Input id="players" inputMode="numeric" placeholder={s.sport === "PICKLEBALL" ? "4" : "14"} value={s.players} onChange={(e) => update({ players: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
              </div>
              <div>
                <label htmlFor="team" className="mb-2 block text-[15px] font-medium">{t("Team name (optional)")}</label>
                <Input id="team" maxLength={40} value={s.team} onChange={(e) => update({ team: e.target.value })} />
              </div>
            </div>

            <div className="card p-[18px]">{summary}</div>

            <div className="flex flex-col gap-1">
              <label className="tap flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
                <input type="checkbox" className="size-6 shrink-0 accent-coal" checked={s.optIn} onChange={(e) => update({ optIn: e.target.checked })} />
                {t("Send booking confirmation on WhatsApp")}
              </label>
              <label className="tap flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
                <input id="terms" type="checkbox" className="size-6 shrink-0 accent-coal" checked={s.terms} onChange={(e) => update({ terms: e.target.checked })} data-testid="terms" />
                <span>
                  I agree to the <Link href="/refund-policy" target="_blank" className="font-medium underline underline-offset-4">rules</Link> and{" "}
                  <Link href="/terms" target="_blank" className="font-medium underline underline-offset-4">terms</Link>
                </span>
              </label>
              <p className="mt-1 text-[13px] text-muted" data-testid="form-policy">{settings.policy}</p>
            </div>
            <div aria-live="polite" className="empty:hidden">{hint && missing && <Alert tone="warn">{t(missing.text)}</Alert>}</div>
            {error && <Alert>{error}</Alert>}
          </div>
        )}

        {s.hold && (
          <>
            <PaymentPanel hold={s.hold} sticky>
              {s.priceChange && (
                <div data-testid="price-updated">
                  <Alert tone="warn">
                    <strong>Price updated.</strong> This slot now costs {inr(s.hold.total)} (we showed {inr(s.priceChange.total)}). Pay{" "}
                    {inr(s.hold.advance)} now{s.hold.balance > 0 ? `, ${inr(s.hold.balance)} at the venue` : ""} — or press &ldquo;Start again&rdquo;.
                  </Alert>
                </div>
              )}
              <div className="card p-[18px]">{summary}</div>
              <p className="text-[13px] text-muted">
                {t("Booking code")}: <strong className="font-mono text-ink" data-testid="hold-code">{s.hold.bookingCode}</strong>
              </p>
              <p className="text-[13px] leading-relaxed text-muted">
                {settings.policy} <Link href="/refund-policy" target="_blank" className="font-medium text-ink underline underline-offset-4">Read more</Link>
              </p>
            </PaymentPanel>
            <button type="button" onClick={startOver} className="tap min-h-11 self-center px-4 text-[13px] font-semibold text-muted underline">
              {t("Start again")}
            </button>
          </>
        )}
      </div>

      {step !== 3 && (
        <FlowBar>
          <div className="min-w-0">
            <p className="font-display text-2xl font-semibold leading-tight tabular-nums" data-testid="live-total">
              {selected.length ? <AnimatedNumber value={price.total} format={inr} /> : "—"}
            </p>
            <p className="truncate text-[13px] tabular-nums text-muted">
              {!selected.length ? t("Tap a time above") : step === 1 ? timeLabel : `${t("Advance to pay")}: ${inr(price.advance)}`}
            </p>
          </div>
          {step === 1 ? (
            <Button type="button" className="shrink-0" disabled={!selected.length} onClick={() => update({ step: 2 })} data-testid="next-action">
              {t("Continue")}
            </Button>
          ) : (
            <Button type="button" className="shrink-0" loading={creating} onClick={createHold} data-testid="hold-button">
              {creating ? t("Keeping your slot…") : t("Continue to pay")}
            </Button>
          )}
        </FlowBar>
      )}
    </div>
  );
}
