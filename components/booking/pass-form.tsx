"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert, Input } from "@/components/ui/field";
import { chipClass } from "@/components/booking/chips";
import { FlowBar } from "@/components/booking/flow-bar";
import { PhoneCheck, PHONE_RE } from "@/components/booking/phone-check";
import { useT } from "@/components/site/site-context";
import { api, ApiError, cn, inr } from "@/lib/utils";
import { passPrice, type PassPrices, type PassTime } from "@/lib/booking/slots";
import type { HoldResponse } from "@/lib/booking/service";

type Start = { key: string; label: string; range: string; times: PassTime[] };
const H = "font-display text-lg font-semibold leading-snug";
/** The unpaid pass of this tab, so coming back here offers to finish paying it. */
const HOLD_KEY = "bba-pass-hold";

/**
 * Books the monthly pass: start day, fixed daily hour, name, checked mobile number. The server holds all
 * 30 days and prices them again; the customer then pays the advance on the booking page.
 */
export function PassForm({ starts, prices, policy }: { starts: Start[]; prices: PassPrices; policy: string }) {
  const t = useT();
  const router = useRouter();
  const [startKey, setStartKey] = useState((starts.find((s) => s.times.some((x) => x.free)) ?? starts[0]).key);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [optIn, setOptIn] = useState(true);
  const [terms, setTerms] = useState(false);
  const start = starts.find((s) => s.key === startKey) ?? starts[0];
  const picked = start.times.find((x) => x.time === time && x.free) ?? null;
  const price = picked ? passPrice(prices, picked.time) : null;

  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const refreshSession = useCallback(async () => {
    const r = await api<{ phone: string | null }>("/api/session/phone").catch(() => null);
    setVerifiedPhone(r?.phone ?? null);
    return r?.phone ?? null;
  }, []);
  useEffect(() => {
    void refreshSession().then((p) => p && setPhone((old) => old || p.replace(/^\+91/, "")));
  }, [refreshSession]);
  const phoneVerified = !!phone && verifiedPhone === `+91${phone}`;

  const [unpaid, setUnpaid] = useState<string | null>(null);
  useEffect(() => {
    try {
      const h = JSON.parse(sessionStorage.getItem(HOLD_KEY) ?? "null") as { code: string; until: string } | null;
      if (h && new Date(h.until).getTime() > Date.now()) setUnpaid(h.code);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const cleanName = name.replace(/\s+/g, " ").trim();
  const missing =
    cleanName.length < 2
      ? { text: "Write your name to continue.", field: "pass-name" }
      : !phoneVerified
        ? { text: "Please verify your mobile number to continue.", field: "phone" }
        : !terms
          ? { text: "Tick “I agree” to continue.", field: "terms" }
          : null;

  const book = async () => {
    if (!picked || busy) return;
    if (missing) {
      setHint(true);
      if (missing.field === "phone" && PHONE_RE.test(phone)) setVerifying(true);
      else document.getElementById(missing.field)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const hold = await api<HoldResponse>("/api/passes", {
        method: "POST",
        json: { start: start.key, time: picked.time, name: cleanName, whatsappOptIn: optIn, acceptTerms: true, idempotencyKey: crypto.randomUUID() },
      });
      try {
        sessionStorage.setItem(HOLD_KEY, JSON.stringify({ code: hold.bookingCode, until: hold.holdExpiresAt }));
      } catch {
        /* ignore */
      }
      router.push(`/booking/${hold.bookingCode}`);
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
      if (e instanceof ApiError && e.code === "SLOT_TAKEN") {
        setTime(null);
        router.refresh(); // read the free hours again
        document.getElementById("pass-time")?.scrollIntoView();
      } else if (e instanceof ApiError && e.code === "PHONE_NOT_VERIFIED") setVerifiedPhone(null);
    }
  };

  return (
    <>
      {unpaid && (
        <Alert tone="info">
          {t("You have a pass waiting for payment.")} <Link href={`/booking/${unpaid}`} className="font-semibold underline underline-offset-4">{t("Pay now")}</Link>
        </Alert>
      )}
      <section aria-labelledby="pass-start" className="card flex flex-col gap-4 p-[18px]">
        <h2 id="pass-start" className={H}>{t("Start date")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {starts.map((s) => (
            <button key={s.key} type="button" aria-pressed={s.key === start.key} onClick={() => setStartKey(s.key)} className={cn("tap min-h-14 rounded-lg border px-3 py-2.5 text-[15px] font-medium transition", s.key === start.key ? "border-coal bg-coal text-white" : "border-transparent bg-surface-low hover:border-coal")}>
              {t(s.label)}
              <span className="block font-normal tabular-nums opacity-90">{s.range}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="pass-time" className="card flex flex-col gap-4 p-[18px]">
        <h2 id="pass-time" className={H}>{t("Choose your fixed daily time")}</h2>
        <div role="alert" className="empty:hidden">{error && <Alert>{error}</Alert>}</div>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {start.times.map((x) => (
            <li key={x.time}>
              <button type="button" disabled={!x.free} aria-pressed={x.free ? picked?.time === x.time : undefined} onClick={() => { setError(null); setTime(x.time === time ? null : x.time); }} data-pass-time={x.time} className={chipClass(x.free ? (picked?.time === x.time ? "on" : "free") : "off")}>
                <span className={cn("text-[15px] font-medium tabular-nums", !x.free && !x.started && "line-through")}>{x.label}</span>
                <span className="mt-0.5 text-[13px] tabular-nums">{x.free ? inr(passPrice(prices, x.time).total) : t(x.started ? "Started today" : "Taken")}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {picked && price && (
        <>
          <section aria-labelledby="pass-you" className="card flex flex-col gap-5 p-[18px]">
            <h2 id="pass-you" className={H}>{t("Your details")}</h2>
            <div>
              <label htmlFor="pass-name" className="mb-2 block text-[15px] font-medium">{t("Your name")}</label>
              <Input id="pass-name" autoComplete="name" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Karthik Reddy")} />
            </div>
            <div>
              <PhoneCheck phone={phone} onPhone={setPhone} verified={phoneVerified} verifying={verifying} setVerifying={setVerifying} onVerified={refreshSession} />
            </div>
          </section>

          <section aria-labelledby="pass-sum" className="card p-[18px]">
            <h2 id="pass-sum" className={H}>{t("Pickleball monthly pass")}</h2>
            <p className="mt-1 tabular-nums text-muted">
              {picked.label} – {picked.endLabel}, {t("every day")}
              <span className="block">{start.range}</span>
            </p>
            <dl className="mt-5 space-y-3 tabular-nums" data-testid="pass-price">
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("Pass price, 30 days")}</dt><dd>{inr(price.total)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("Pay at the venue on day 1")}</dt><dd>{inr(price.balance)}</dd></div>
              <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4 text-lg font-semibold"><dt>{t("Pay online now")}</dt><dd className="text-2xl">{inr(price.advance)}</dd></div>
            </dl>
            <p className="mt-5 rounded-lg bg-warn-soft px-4 py-3 text-[15px] text-warn-ink" data-testid="pass-policy">{t(policy)}</p>
          </section>

          <div className="flex flex-col gap-1">
            <label className="tap flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
              <input type="checkbox" className="size-6 shrink-0 accent-coal" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
              {t("Send booking confirmation on WhatsApp")}
            </label>
            <label className="tap flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
              <input id="terms" type="checkbox" className="size-6 shrink-0 accent-coal" checked={terms} onChange={(e) => setTerms(e.target.checked)} data-testid="terms" />
              <span>
                I agree to the <Link href="/refund-policy#monthly-pass" target="_blank" className="font-medium underline underline-offset-4">rules</Link> and{" "}
                <Link href="/terms" target="_blank" className="font-medium underline underline-offset-4">terms</Link>
              </span>
            </label>
            <div aria-live="polite" className="empty:hidden">{hint && missing && <Alert tone="warn">{t(missing.text)}</Alert>}</div>
          </div>
        </>
      )}

      <FlowBar>
        <div className="min-w-0" aria-live="polite">
          <p className="font-display text-2xl font-semibold leading-tight tabular-nums" data-testid="pass-total">{price ? inr(price.total) : "—"}</p>
          <p className="truncate text-[13px] tabular-nums text-muted">{price ? `${t("Pay online now")}: ${inr(price.advance)}` : t("Tap a time above")}</p>
        </div>
        <Button type="button" className="shrink-0" disabled={!picked} loading={busy} onClick={book} data-testid="pass-book">
          {t("Continue to pay")}
        </Button>
      </FlowBar>
    </>
  );
}
