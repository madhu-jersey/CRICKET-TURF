import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { siteConfig } from "@/config/site";
import { getBookingByCode, netPaid } from "@/lib/booking/data";
import { balanceApplies } from "@/lib/booking/balance";
import { passInfo } from "@/lib/booking/pass";
import { PASS_DAYS } from "@/lib/booking/slots";
import { PASS_POLICY } from "@/lib/policy";
import { holdResponseFor, previewCustomerRefund } from "@/lib/booking/service";
import { getVerifiedPhone, maskPhone } from "@/lib/auth/phone";
import { formatDate, formatTimeRange } from "@/lib/time";
import { bookingCodeSchema } from "@/lib/validation";
import { PaymentPanel } from "@/components/booking/payment-panel";
import { Celebrate } from "@/components/booking/celebrate";
import { CancelBooking } from "@/components/booking/cancel-booking";
import { RefundStatus } from "@/components/booking/refund-status";
import { ButtonLink } from "@/components/ui/button";
import { CalendarIcon, ChatIcon, MapIcon, ShareIcon } from "@/components/ui/icons";
import { getT } from "@/lib/lang-server";
import { Alert } from "@/components/ui/field";
import { inr } from "@/lib/utils";
import { headers } from "next/headers";
import { hitRateLimit, ipFromHeaders } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", cls: "bg-warn-soft text-warn-ink" },
  CONFIRMED: { label: "Confirmed", cls: "bg-mint text-mint-ink" },
  COMPLETED: { label: "Completed", cls: "bg-surface-high text-ink" },
  EXPIRED: { label: "Expired", cls: "bg-surface-high text-ink" },
  CANCELLED: { label: "Cancelled", cls: "bg-danger-soft text-danger-ink" },
  REFUNDED: { label: "Cancelled · refunded", cls: "bg-mint text-mint-ink" },
  NO_SHOW: { label: "No-show", cls: "bg-surface-high text-ink" },
};

function gcalLink(title: string, start: Date, end: Date, details: string, location: string, days = 1) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${f(start)}/${f(end)}`, details, location });
  if (days > 1) p.set("recur", `RRULE:FREQ=DAILY;COUNT=${days}`);
  return `https://calendar.google.com/calendar/render?${p}`;
}

export default async function BookingPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ paid?: string }> }) {
  const parsed = bookingCodeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  // Booking pages are reachable by code; cap views per network so codes can't be scanned. [SEC-11]
  if (!(await hitRateLimit(`booking-view:${ipFromHeaders(await headers())}`, 60, 10 * 60_000))) notFound();
  const d = await getBookingByCode(code);
  if (!d) notFound();
  const { paid: justPaid } = await searchParams;
  const b = d.booking;
  const now = new Date();
  // A pass has one page: the one of its first day.
  const pass = b.passId ? await passInfo(b.passId, now) : null;
  if (pass && pass.leadCode !== code) redirect(`/booking/${pass.leadCode}`);
  const holdAlive = b.status === "PENDING_PAYMENT" && b.holdExpiresAt && b.holdExpiresAt > now;
  const hold = holdAlive ? await holdResponseFor(code, null).catch(() => null) : null;
  const paidOnline = netPaid(d.payments.filter((p) => p.kind === "ADVANCE"));
  const verifiedPhone = await getVerifiedPhone();
  // Anyone with the code sees only first name + masked phone; the verified owner sees their full name. [SEC-05]
  const isOwner = verifiedPhone === d.customer.phone;
  const refundPreview = !pass && b.status === "CONFIRMED" && b.startAt > now ? await previewCustomerRefund(code, now) : null;
  const qr = await QRCode.toString(code, { type: "svg", margin: 1, color: { dark: "#1a1a1c", light: "#ffffff" } });
  const sportLabel = siteConfig.sports[d.sport].label;
  const when = formatTimeRange(b.startAt, b.endAt);
  // Day 1 of a pass is "completed" after it is played; the pass itself goes on until its last day.
  const passRunning = !!pass && pass.daysLeft > 0;
  const confirmed = b.status === "CONFIRMED" || passRunning;
  const status = STATUS[confirmed ? "CONFIRMED" : b.status] ?? { label: b.status, cls: "bg-surface-high" };
  const { t } = await getT();
  // No booking code or name in here: it goes to a whole group chat.
  const shareText = `We're playing ${sportLabel.toLowerCase()} at ${siteConfig.name}!\n${pass ? pass.dates : formatDate(b.startAt)}, ${when}\n${d.courtName}\nDirections: ${siteConfig.directionsUrl}`;
  const cancelNote = b.status === "CANCELLED" || b.status === "REFUNDED" ? b.cancelReason : null;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6 px-[18px] pb-20 pt-8">
      {confirmed && justPaid ? (
        <div className="flex flex-col items-start gap-2" role="status">
          <Celebrate />
          <h1 className="font-display text-3xl font-bold leading-tight md:text-4xl">{t(pass ? "Pass booked!" : "Slot confirmed!")}</h1>
          <p className="text-lg text-muted">{pass ? pass.dates : formatDate(b.startAt)}, {when}</p>
          <p className="inline-flex items-center gap-2 text-muted">
            {d.customer.whatsappOptIn ? <><ChatIcon className="size-4" /> {`Details sent on WhatsApp to ${maskPhone(d.customer.phone)}`}</> : "Take a screenshot and show it at the counter"}
          </p>
        </div>
      ) : (
        <h1 className="font-display text-3xl font-bold leading-tight">{t(pass ? "Your monthly pass" : "Your booking")}</h1>
      )}

      <article className="card overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-[13px] text-muted">{t("Booking code")}</p>
            <p className="font-display text-xl font-semibold tabular-nums" data-testid="booking-code">{code}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.cls}`} data-testid="booking-status">{status.label}</span>
        </header>

        {/* First in the card, so it is on screen right after a cancel, even on a small phone. [SEC-69] */}
        {(cancelNote || b.refundAmount > 0 || b.refundPendingAmount > 0) && (
          <div className="space-y-3 px-5 pt-5">
            {cancelNote && <Alert tone="info">{cancelNote}</Alert>}
            <RefundStatus refunded={b.refundAmount} pending={b.refundPendingAmount} />
          </div>
        )}

        <div className="flex items-start justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="font-display text-2xl font-semibold leading-tight">{pass ? t("Pickleball monthly pass") : sportLabel}</p>
            <p className="text-sm text-muted">{d.courtName}</p>
            <p className="mt-3 font-semibold tabular-nums" data-testid="booking-dates">{pass ? pass.dates : formatDate(b.startAt)}</p>
            <p className="font-semibold tabular-nums">{when}</p>
            {passRunning && <p className="text-sm text-muted" data-testid="pass-days-left">{pass.daysLeft === 1 ? "1 day left" : `${pass.daysLeft} days left`}</p>}
            <p className="mt-3 text-sm text-muted">{isOwner ? d.customer.name : d.customer.name.split(" ")[0]}<span className="block tabular-nums">{maskPhone(d.customer.phone)}</span></p>
          </div>
          {(confirmed || b.status === "COMPLETED") && (
            <figure className="w-28 shrink-0 text-center">
              <div className="rounded bg-white p-1" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for booking ${code}`} />
              <figcaption className="mt-1 text-xs text-muted">Show at the counter</figcaption>
            </figure>
          )}
        </div>

        <dl className="mx-5 space-y-2.5 border-t border-line py-5 tabular-nums">
          <div className="flex justify-between gap-3"><dt className="text-muted">{t("Total")}</dt><dd className="text-right font-semibold">{inr(b.totalAmount)}{b.discountAmount > 0 && <span className="block text-[13px] text-good">You saved {inr(b.discountAmount)} (first booking)</span>}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">{b.status === "PENDING_PAYMENT" ? "Advance due" : "Paid online"}</dt><dd className="font-semibold">{inr(b.status === "PENDING_PAYMENT" ? b.advanceAmount : paidOnline)}</dd></div>
          {balanceApplies(b.status) && (
            <div className="flex items-center justify-between gap-3 text-lg font-semibold"><dt>{t(pass ? "Pay at the venue on day 1" : "Balance at venue")}</dt><dd>{b.balancePaidAt ? "Paid" : inr(b.balanceAmount)}</dd></div>
          )}
          {b.refundAmount > 0 && <div className="flex justify-between gap-3"><dt className="text-muted">Refunded</dt><dd className="font-semibold">{inr(b.refundAmount)}</dd></div>}
        </dl>

        {(hold || b.status === "PENDING_PAYMENT" || b.status === "EXPIRED") && (
          <div className="border-t border-line p-5">
            {hold && (
              <PaymentPanel hold={hold} againHref={pass ? "/pass" : undefined}>
                {pass && <p className="rounded-lg bg-warn-soft px-4 py-3 text-[15px] text-warn-ink">{t(PASS_POLICY)}</p>}
              </PaymentPanel>
            )}
            {b.status === "PENDING_PAYMENT" && !hold && <Alert tone="warn">The payment window for this booking has closed.</Alert>}
            {b.status === "EXPIRED" && <Alert tone="warn">This hold expired before payment completed, so the slot was released.</Alert>}
          </div>
        )}
      </article>

      {confirmed && (
        <div className="flex flex-col gap-3">
          <ButtonLink href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"><ShareIcon className="size-5" /> {t("Share with team")}</ButtonLink>
          <div className="grid grid-cols-2 gap-3">
            <ButtonLink href={siteConfig.directionsUrl} target="_blank" rel="noopener noreferrer" variant="outline" className="px-2"><MapIcon className="size-5" /> {t("Get directions")}</ButtonLink>
            <ButtonLink
              href={gcalLink(`${sportLabel} at ${siteConfig.name}`, b.startAt, b.endAt, `Booking ${code}. ${d.courtName}. Balance due at venue: ${inr(b.balancePaidAt ? 0 : b.balanceAmount)}.`, siteConfig.streetAddress, pass ? PASS_DAYS : 1)}
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              className="px-2"
              aria-label="Add to Google Calendar"
            >
              <CalendarIcon className="size-5" /> Add to calendar
            </ButtonLink>
          </div>
        </div>
      )}
      {pass && confirmed && <p className="text-[15px] text-muted" data-testid="pass-policy">{t(PASS_POLICY)}</p>}
      {confirmed && refundPreview && (
        <CancelBooking bookingCode={code} refund={refundPreview.refund} paid={refundPreview.paid} policy={refundPreview.policy} canCancel={refundPreview.canCancel} verified={verifiedPhone === d.customer.phone} />
      )}
      {!hold && <ButtonLink href={pass && !confirmed ? "/pass" : "/book"} variant={confirmed ? "outline" : "primary"}>{t("Book another slot")}</ButtonLink>}
      <p className="text-[15px] text-muted">
        Questions? Call <a className="font-medium text-ink underline underline-offset-4" href={`tel:${siteConfig.phoneE164}`}>{siteConfig.phoneDisplay}</a>
      </p>
    </div>
  );
}
