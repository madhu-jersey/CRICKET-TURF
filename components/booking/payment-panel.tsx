"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/components/ui/button";
import { AlertIcon, ChatIcon, ClockIcon, LockIcon } from "@/components/ui/icons";
import { FlowBar } from "@/components/booking/flow-bar";
import { useSite, useT, whatsappLink } from "@/components/site/site-context";
import { api, ApiError, cn, inr } from "@/lib/utils";
import type { HoldResponse } from "@/lib/booking/service";
import { siteConfig } from "@/config/site";

type Order = NonNullable<HoldResponse["order"]>;
type CheckoutResult = { orderId: string; paymentId: string; signature: string };

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: (r: unknown) => void): void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not open the payment page. Check your internet and try again."));
    document.body.appendChild(s);
  });
}

export function useCountdown(until: string | null) {
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!until) return;
    const tick = () => setLeft(new Date(until).getTime() - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until]);
  return Math.max(0, left);
}

const mmss = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export function HoldTimer({ until }: { until: string | null }) {
  const t = useT();
  const left = useCountdown(until);
  return (
    <div role="timer" aria-live="off" className="flex items-center justify-between gap-3 rounded-xl bg-warn-soft px-3.5 py-3 text-sm font-semibold text-warn-ink">
      <span className="flex items-center gap-2">
        <ClockIcon className={cn("size-5", left < 120_000 && "animate-pulse motion-reduce:animate-none")} />
        {t("Slot held for")}
      </span>
      <span className="text-xl font-bold tabular-nums" data-testid="hold-timer">
        {mmss(left)}
      </span>
    </div>
  );
}

/**
 * Pays the advance for a held booking (Razorpay Checkout or the mock checkout). Both end in
 * POST /api/payments/verify, then the booking page shows the server's truth. Failure or closing the
 * window keeps the hold, and "Try again" restarts it. With `sticky` the pay button sits in a bar at
 * the bottom of the screen (booking step 3). `children` is what is being paid for.
 */
export function PaymentPanel({ hold, onExpired, sticky = false, children }: { hold: HoldResponse; onExpired?: () => void; sticky?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  const t = useT();
  const { phone: venuePhone } = useSite();
  const [order, setOrder] = useState<Order | null>(hold.order);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"idle" | "failed" | "closed" | "verifying" | "expired">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [mockOpen, setMockOpen] = useState(false);
  const left = useCountdown(hold.holdExpiresAt);
  const expiredRef = useRef(false);

  useEffect(() => {
    if (hold.holdExpiresAt && left <= 0 && !expiredRef.current && phase !== "verifying") {
      expiredRef.current = true;
      setPhase("expired");
      setMockOpen(false);
      onExpired?.();
    }
  }, [left, hold.holdExpiresAt, phase, onExpired]);

  const verify = useCallback(
    async (r: CheckoutResult) => {
      setPhase("verifying");
      setMessage(null);
      try {
        await api("/api/payments/verify", { method: "POST", json: r });
        try {
          sessionStorage.removeItem("bba-booking-form");
        } catch {
          /* ignore */
        }
        router.push(`/booking/${hold.bookingCode}?paid=1`);
        router.refresh();
      } catch (e) {
        setPhase("failed");
        setMessage(`${(e as Error).message} If money was cut from your account, your booking will be confirmed automatically or the money returned.`);
      }
    },
    [hold.bookingCode, router],
  );

  const fail = (reason: string) => {
    setOrder(null); // a failed order can't be reused; "Try again" asks for a fresh one
    setPhase("failed");
    setMessage(reason);
    window.scrollTo({ top: 0 });
  };

  const pay = async () => {
    setBusy(true);
    setMessage(null);
    setPhase((p) => (p === "failed" || p === "closed" ? "idle" : p));
    try {
      let o = order;
      if (!o) {
        const fresh = await api<HoldResponse>(`/api/bookings/${hold.bookingCode}/pay`, { method: "POST" });
        if (!fresh.order) {
          router.push(`/booking/${hold.bookingCode}`);
          router.refresh();
          return;
        }
        o = fresh.order;
        setOrder(o);
      }
      if (o.provider === "mock") {
        setMockOpen(true);
        return;
      }
      await loadRazorpay();
      const rz = new window.Razorpay!({
        key: o.keyId,
        order_id: o.orderId,
        amount: o.amountPaise,
        currency: o.currency,
        name: siteConfig.name,
        description: `Advance for ${hold.bookingCode}`,
        prefill: { name: hold.prefill.name, contact: hold.prefill.phone },
        theme: { color: "#0f3d2e" },
        handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
          void verify({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
        modal: { ondismiss: () => setPhase((p) => (p === "verifying" || p === "failed" ? p : "closed")) },
      });
      rz.on("payment.failed", () => fail("The bank did not accept the payment."));
      rz.open();
    } catch (e) {
      if (e instanceof ApiError && e.code === "HOLD_EXPIRED") {
        setPhase("expired");
        onExpired?.();
      } else setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const simulate = async (outcome: "success" | "failure") => {
    if (!order) return;
    setBusy(true);
    try {
      const r = await api<CheckoutResult & { failed?: boolean; reason?: string }>("/api/payments/mock/simulate", { method: "POST", json: { orderId: order.orderId, outcome } });
      setMockOpen(false);
      if (r.failed) fail(r.reason ?? "The bank did not accept the payment.");
      else await verify(r);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (phase === "expired") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-warn-soft px-4 py-8 text-center text-warn-ink" role="alert">
        <ClockIcon className="size-10" />
        <h2 className="font-display text-2xl font-bold uppercase">Time is up</h2>
        <p className="text-sm leading-relaxed">
          The payment wasn&apos;t finished in time, so the slot is free again. If money was cut from your account, we&apos;ll confirm the booking or return the money automatically.
        </p>
        <a href="/book" className={buttonClass("dark", "md", "w-full max-w-xs")}>{t("Book again")}</a>
      </div>
    );
  }

  const failed = phase === "failed";
  const retry = failed || phase === "closed";
  const button = (
    <Button className={sticky ? "flex-1" : "w-full"} onClick={pay} loading={busy || phase === "verifying"} data-testid={failed ? "retry-payment" : "pay-button"}>
      {phase === "verifying" ? "Confirming your payment…" : retry ? `${t("Try again")} · ${inr(hold.advance)}` : (<><LockIcon className="size-5" /> {t("Pay {amount} advance", { amount: inr(hold.advance) })}</>)}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      {failed && (
        <div role="alert" aria-labelledby="fail-title" className="flex flex-col items-center gap-2 rounded-2xl bg-warn-soft px-4 py-6 text-center text-warn-ink">
          <AlertIcon className="size-10 text-warn" />
          <h2 id="fail-title" className="font-display text-2xl font-bold uppercase leading-tight">{t("Payment failed")}</h2>
          <p className="text-sm">{message ?? "The payment did not go through."}</p>
          <p className="text-sm font-semibold">Don&apos;t worry — your slot is still held for you.</p>
          <p className="text-xs">If money was cut from your account, it comes back automatically in 5–7 days.</p>
        </div>
      )}
      <HoldTimer until={hold.holdExpiresAt} />
      {phase === "closed" && (
        <p className="rounded-xl bg-surface-low px-3.5 py-3 text-sm" role="status">You closed the payment page. Your slot is still held — tap the button to pay.</p>
      )}
      {message && !failed && <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger-ink" role="alert">{message}</p>}
      {children}
      {!sticky && button}
      <p className="flex items-center justify-center gap-1.5 text-center text-[13px] text-muted">
        <LockIcon className="size-4 text-turf" /> Safe payment by Razorpay · UPI, cards, net banking
      </p>
      {failed && (
        <a href={whatsappLink(venuePhone, `Hi, my payment for booking ${hold.bookingCode} failed. Please help.`)} target="_blank" rel="noopener noreferrer" className="tap flex min-h-11 items-center justify-center gap-2 text-[13px] font-semibold text-turf underline">
          <ChatIcon className="size-5" /> {t("Need help? WhatsApp the venue")}
        </a>
      )}
      {sticky && <FlowBar>{button}</FlowBar>}

      {mockOpen && order && (
        <div className="fixed inset-0 z-[60] grid place-items-end bg-turf/60 sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="mock-title">
          <div className="w-full max-w-sm animate-[sheet_.35s_cubic-bezier(.2,.9,.3,1)_both] rounded-t-3xl bg-surface p-6 pb-[max(env(safe-area-inset-bottom),24px)] text-ink shadow-2xl sm:rounded-3xl">
            <p className="text-xs font-bold uppercase tracking-widest text-muted">Test payment page (demo)</p>
            <h2 id="mock-title" className="mt-1 font-display text-3xl font-extrabold uppercase">Pay {inr(order.amountPaise / 100)}</h2>
            <p className="mt-2 text-sm text-muted">
              In the real site, the customer pays by UPI or card here. In the demo, choose what happens. Order <span className="font-mono text-xs">{order.orderId}</span>
            </p>
            <div className="mt-6 grid gap-3">
              <Button onClick={() => simulate("success")} loading={busy} className="h-14" data-testid="mock-success">Simulate success</Button>
              <Button variant="danger" onClick={() => simulate("failure")} disabled={busy} className="h-14" data-testid="mock-failure">Simulate failure</Button>
              <Button variant="light" onClick={() => { setMockOpen(false); setPhase("closed"); }} disabled={busy}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
