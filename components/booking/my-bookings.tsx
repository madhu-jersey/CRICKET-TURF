"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { useSite, useT, whatsappLink } from "@/components/site/site-context";
import { Alert, FieldError, Input, Label } from "@/components/ui/field";
import { OtpVerify } from "@/components/booking/otp-verify";
import { api, ApiError, cn, inr } from "@/lib/utils";
import { siteConfig, type SportKey } from "@/config/site";

type Row = { bookingCode: string; startAt: string; endAt: string; status: string; totalAmount: number; advanceAmount: number; balanceAmount: number; balancePaidAt: string | null; refundAmount: number; courtId: string; courtName: string; sport: SportKey; passDaysLeft: number | null };

const fmtDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const fmtTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
const time = (iso: string) => fmtTime.format(new Date(iso)).toUpperCase();
const PILL: Record<string, string> = { CONFIRMED: "text-good", PENDING_PAYMENT: "text-warn", CANCELLED: "text-danger-ink", REFUNDED: "text-muted" };
const LABEL: Record<string, string> = { PENDING_PAYMENT: "Awaiting payment", CONFIRMED: "Confirmed", COMPLETED: "Completed", EXPIRED: "Expired", CANCELLED: "Cancelled", REFUNDED: "Refunded", NO_SHOW: "No-show" };

function BookingCard({ r, live }: { r: Row; live: boolean }) {
  const t = useT();
  const { phone } = useSite();
  const pending = r.status === "PENDING_PAYMENT";
  const isPass = r.passDaysLeft !== null;
  const status = isPass && live && r.status !== "PENDING_PAYMENT" ? "CONFIRMED" : r.status;
  const when = `${isPass ? `${t("From")} ` : ""}${fmtDay.format(new Date(r.startAt))}, ${time(r.startAt)} – ${time(r.endAt)}${isPass ? `, ${t("every day")}` : ""}`;
  const money = r.refundAmount > 0 ? `Refunded ${inr(r.refundAmount)}` : pending ? `Advance due ${inr(r.advanceAmount)}` : live ? `Paid ${inr(r.advanceAmount)} · Balance ${r.balancePaidAt ? "paid" : inr(r.balanceAmount)}` : `Total ${inr(r.totalAmount)}`;
  return (
    <li className="card p-5">
      <Link href={`/booking/${r.bookingCode}`} className="block">
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="font-display text-xl font-semibold leading-tight">{t(isPass ? "Pickleball monthly pass" : siteConfig.sports[r.sport].label)}</span>
            <span className={cn("shrink-0 text-[15px] font-medium", PILL[status] ?? "text-muted")}>{LABEL[status] ?? status}</span>
          </span>
          <span className="mt-0.5 block text-muted">{r.courtName}</span>
          <span className="mt-3 block font-medium tabular-nums">{when}</span>
          <span className="block tabular-nums text-muted">{money}</span>
          <span className="block text-[15px] tabular-nums text-muted">{r.bookingCode}</span>
        </span>
      </Link>
      <div className="mt-4 flex gap-2">
        {pending && live ? (
          <ButtonLink href={`/booking/${r.bookingCode}`} className="flex-1">{t("Pay now")}</ButtonLink>
        ) : live && isPass ? (
          <ButtonLink href={`/booking/${r.bookingCode}`} variant="outline" className="flex-1">{t("See your pass")}</ButtonLink>
        ) : live ? (
          <>
            {/* Moving a booking is done by the venue, so this opens a ready-written WhatsApp message. */}
            <a href={whatsappLink(phone, `Hi, I'd like to move booking ${r.bookingCode} (${when}) to another time.`)} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "flex-1 px-2")}>{t("Reschedule")}</a>
            <ButtonLink href={`/booking/${r.bookingCode}#cancel`} variant="outline" className="flex-1 px-2 !text-ember">{t("Cancel slot")}</ButtonLink>
          </>
        ) : (
          <ButtonLink href={isPass ? "/pass" : `/book?sport=${siteConfig.sports[r.sport].slug}&court=${r.courtId}`} variant="outline" className="flex-1">{t("Book again")}</ButtonLink>
        )}
      </div>
    </li>
  );
}

export function MyBookings() {
  const t = useT();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [me, setMe] = useState("");
  const [stage, setStage] = useState<"loading" | "phone" | "otp" | "list">("loading");
  const [phone, setPhone] = useState("");
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ bookings: Row[] }>("/api/my-bookings");
      setRows(r.bookings);
      setStage("list");
    } catch (e) {
      if (e instanceof ApiError && e.code === "PHONE_NOT_VERIFIED") setStage("phone");
      else {
        setError((e as Error).message);
        setStage("phone");
      }
    }
  }, []);

  useEffect(() => void load(), [load]);

  const [optIn, setOptIn] = useState<boolean | null>(null);
  useEffect(() => {
    if (stage !== "list") return;
    void api<{ phone: string | null }>("/api/session/phone").then((r) => setMe(r.phone ?? "")).catch(() => {});
    void api<{ optIn: boolean }>("/api/my-bookings/whatsapp").then((r) => setOptIn(r.optIn)).catch(() => {});
  }, [stage]);
  const toggleWhatsapp = async () => {
    if (optIn === null) return;
    const r = await api<{ optIn: boolean }>("/api/my-bookings/whatsapp", { method: "POST", json: { optIn: !optIn } }).catch(() => null);
    if (r) setOptIn(r.optIn);
  };

  const signOut = async () => {
    await api("/api/session/phone", { method: "DELETE" }).catch(() => {});
    setRows([]);
    setPhone("");
    setStage("phone");
  };

  if (stage === "loading") return <div className="h-40 animate-pulse rounded-2xl bg-surface-low" />;

  if (stage === "list") {
    const now = Date.now();
    const upcoming = rows.filter((r) => (r.passDaysLeft ?? 0) > 0 || (new Date(r.endAt).getTime() > now && ["CONFIRMED", "PENDING_PAYMENT"].includes(r.status))).reverse();
    const past = rows.filter((r) => !upcoming.includes(r));
    const shown = tab === "upcoming" ? upcoming : past;
    return (
      <div className="flex flex-col gap-7">
        <p className="flex items-center justify-between gap-3 text-[17px]">
          <strong className="tabular-nums">{me.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}</strong>
          <button type="button" className="tap min-h-11 text-[15px] font-medium underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-ink" onClick={signOut}>{t("Change number")}</button>
        </p>
        <div role="group" aria-label={t("My bookings")} className="flex gap-2">
          {([["upcoming", "Upcoming", upcoming], ["past", "Past", past]] as const).map(([key, label, items]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={cn("tap min-h-11 rounded-full px-5 text-[15px] transition", tab === key ? "bg-brand font-semibold text-white" : "bg-surface font-medium text-muted hover:text-ink")}>
              {t(label)} ({items.length})
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <div className="flex flex-col card items-start gap-4 p-6">
            <p className="font-semibold">{t(tab === "upcoming" ? "No upcoming bookings." : "Nothing here yet.")}</p>
            <ButtonLink href="/book">{t("Book a slot")}</ButtonLink>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-4">{shown.map((r) => <BookingCard key={r.bookingCode} r={r} live={tab === "upcoming"} />)}</ul>
            <ButtonLink href="/book" variant="dark">{t("Book another slot")}</ButtonLink>
          </>
        )}
        {optIn !== null && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-2 text-[13px] text-muted">
            <span>WhatsApp booking messages: <strong className="text-ink">{optIn ? "On" : "Off"}</strong></span>
            <button type="button" className="tap min-h-11 text-[15px] font-medium underline decoration-line decoration-2 underline-offset-[6px] hover:decoration-ink" onClick={toggleWhatsapp}>{optIn ? "Stop messages" : "Turn on"}</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="card p-5">
      <h2 className="mb-3 font-display text-2xl font-semibold">{t("Find your bookings")}</h2>
      {error && <Alert className="mb-4">{error}</Alert>}
      {stage === "phone" && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^[6-9]\d{9}$/.test(phone)) return setPhoneErr("Enter a valid 10-digit Indian mobile number.");
            setPhoneErr(null);
            setStage("otp");
          }}
        >
          <Label htmlFor="mb-phone">Mobile number used for booking</Label>
          <div className="flex">
            <span className="grid h-12 place-items-center rounded-l-lg border border-r-0 border-line bg-surface-low px-3.5 text-muted">+91</span>
            <Input id="mb-phone" type="tel" inputMode="numeric" autoComplete="tel-national" className="rounded-l-none" value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} aria-invalid={!!phoneErr} aria-describedby={phoneErr ? "mb-err" : undefined} />
          </div>
          <FieldError id="mb-err">{phoneErr}</FieldError>
          <Button type="submit" variant="dark" size="lg" className="mt-5 w-full">{t("Send code")}</Button>
        </form>
      )}
      {stage === "otp" && <OtpVerify target={{ phone: `+91${phone}` }} onVerified={() => void load()} onChangeNumber={() => setStage("phone")} />}
    </div>
  );
}
