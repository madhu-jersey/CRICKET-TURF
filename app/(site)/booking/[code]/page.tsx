import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { siteConfig } from "@/config/site";
import { getBookingByCode, netPaid } from "@/lib/booking/data";
import { balanceApplies } from "@/lib/booking/balance";
import { holdResponseFor, previewCustomerRefund } from "@/lib/booking/service";
import { getVerifiedPhone, maskPhone } from "@/lib/auth/phone";
import { formatDate, formatTimeRange } from "@/lib/time";
import { bookingCodeSchema } from "@/lib/validation";
import { PaymentPanel } from "@/components/booking/payment-panel";
import { Celebrate, SuccessTick } from "@/components/booking/celebrate";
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
  CONFIRMED: { label: "Confirmed", cls: "bg-flood text-flood-ink" },
  COMPLETED: { label: "Completed", cls: "bg-surface-high text-ink" },
  EXPIRED: { label: "Expired", cls: "bg-surface-high text-ink" },
  CANCELLED: { label: "Cancelled", cls: "bg-danger-soft text-danger-ink" },
  REFUNDED: { label: "Cancelled · refunded", cls: "bg-mint text-mint-ink" },
  NO_SHOW: { label: "No-show", cls: "bg-surface-high text-ink" },
};

function gcalLink(title: string, start: Date, end: Date, details: string, location: string) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${f(start)}/${f(end)}`, details, location });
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
  const holdAlive = b.status === "PENDING_PAYMENT" && b.holdExpiresAt && b.holdExpiresAt > now;
  const hold = holdAlive ? await holdResponseFor(code, null).catch(() => null) : null;
  const paidOnline = netPaid(d.payments.filter((p) => p.kind === "ADVANCE"));
  const verifiedPhone = await getVerifiedPhone();
  // Anyone with the code sees only first name + masked phone; the verified owner sees their full name. [SEC-05]
  const isOwner = verifiedPhone === d.customer.phone;
  const refundPreview = b.status === "CONFIRMED" && b.startAt > now ? await previewCustomerRefund(code, now) : null;
  const qr = await QRCode.toString(code, { type: "svg", margin: 1, color: { dark: "#0f3d2e", light: "#ffffff" } });
  const sportLabel = siteConfig.sports[d.sport].label;
  const when = formatTimeRange(b.startAt, b.endAt);
  const status = STATUS[b.status] ?? { label: b.status, cls: "bg-surface-high" };
  const confirmed = b.status === "CONFIRMED";
  const { t } = await getT();
  // No booking code or name in here: it goes to a whole group chat.
  const shareText = `We're playing ${sportLabel.toLowerCase()} at ${siteConfig.name}!\n${formatDate(b.startAt)}, ${when}\n${d.courtName}\nDirections: ${siteConfig.directionsUrl}`;
  const cancelNote = b.status === "CANCELLED" || b.status === "REFUNDED" ? b.cancelReason : null;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 pb-12 pt-6">
      {confirmed && justPaid ? (
        <div className="flex flex-col items-center gap-2 text-center" role="status">
          <Celebrate />
          <SuccessTick />
          <h1 className="mt-2 font-display text-4xl font-extrabold uppercase leading-tight">{t("Slot confirmed!")}</h1>
          <p className="text-sm text-muted">{formatDate(b.startAt)} · {when}</p>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1.5 text-xs font-semibold text-mint-ink">
            {d.customer.whatsappOptIn ? <><ChatIcon className="size-4" /> {`Details sent on WhatsApp to ${maskPhone(d.customer.phone)}`}</> : "Take a screenshot and show it at the counter"}
          </p>
        </div>
      ) : (
        <h1 className="font-display text-4xl font-extrabold uppercase leading-tight">{t("Your booking")}</h1>
      )}

      <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-md">
        <header className="on-turf flex items-center justify-between gap-3 bg-turf px-4 py-3.5 text-white">
          <div>
            <p className="text-xs text-mist">{t("Booking code")}</p>
            <p className="font-mono text-xl font-bold tracking-wide text-flood" data-testid="booking-code">{code}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.cls}`} data-testid="booking-status">{status.label}</span>
        </header>

        {/* First in the card, so it is on screen right after a cancel, even on a small phone. [SEC-69] */}
        {(cancelNote || b.refundAmount > 0 || b.refundPendingAmount > 0) && (
          <div className="space-y-3 px-4 pt-4">
            {cancelNote && <Alert tone="info">{cancelNote}</Alert>}
            <RefundStatus refunded={b.refundAmount} pending={b.refundPendingAmount} />
          </div>
        )}

        <div className="flex items-start justify-between gap-4 p-4">
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold uppercase leading-tight">{sportLabel}</p>
            <p className="text-sm text-muted">{d.courtName}</p>
            <p className="mt-3 font-semibold tabular-nums">{formatDate(b.startAt)}</p>
            <p className="font-semibold tabular-nums">{when}</p>
            <p className="mt-3 text-sm text-muted">{isOwner ? d.customer.name : d.customer.name.split(" ")[0]}<span className="block tabular-nums">{maskPhone(d.customer.phone)}</span></p>
          </div>
          {(confirmed || b.status === "COMPLETED") && (
            <figure className="w-28 shrink-0 text-center">
              <div className="rounded-xl border border-line bg-white p-1.5" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for booking ${code}`} />
              <figcaption className="mt-1 text-xs text-muted">Show at the counter</figcaption>
            </figure>
          )}
        </div>

        <dl className="mx-4 space-y-2 border-t border-dashed border-line py-4 text-sm tabular-nums">
          <div className="flex justify-between gap-3"><dt className="text-muted">{t("Total")}</dt><dd className="text-right font-semibold">{inr(b.totalAmount)}{b.discountAmount > 0 && <span className="block text-xs text-pitch-600">You saved {inr(b.discountAmount)} (first booking)</span>}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">{b.status === "PENDING_PAYMENT" ? "Advance due" : "Paid online"}</dt><dd className="font-semibold">{inr(b.status === "PENDING_PAYMENT" ? b.advanceAmount : paidOnline)}</dd></div>
          {balanceApplies(b.status) && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-mint px-3 py-2 font-semibold text-mint-ink"><dt>{t("Balance at venue")}</dt><dd>{b.balancePaidAt ? "Paid" : inr(b.balanceAmount)}</dd></div>
          )}
          {b.refundAmount > 0 && <div className="flex justify-between gap-3"><dt className="text-muted">Refunded</dt><dd className="font-semibold">{inr(b.refundAmount)}</dd></div>}
        </dl>

        {(hold || b.status === "PENDING_PAYMENT" || b.status === "EXPIRED") && (
          <div className="border-t border-line p-4">
            {hold && <PaymentPanel hold={hold} />}
            {b.status === "PENDING_PAYMENT" && !hold && <Alert tone="warn">The payment window for this booking has closed.</Alert>}
            {b.status === "EXPIRED" && <Alert tone="warn">This hold expired before payment completed, so the slot was released.</Alert>}
          </div>
        )}
      </article>

      {confirmed && (
        <div className="flex flex-col gap-3">
          <ButtonLink href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"><ShareIcon className="size-5" /> {t("Share with team")}</ButtonLink>
          <div className="grid grid-cols-2 gap-3">
            <ButtonLink href={siteConfig.directionsUrl} target="_blank" rel="noopener noreferrer" variant="outline" className="px-2 text-[13px]"><MapIcon className="size-5" /> {t("Get directions")}</ButtonLink>
            <ButtonLink
              href={gcalLink(`${sportLabel} at ${siteConfig.name}`, b.startAt, b.endAt, `Booking ${code}. ${d.courtName}. Balance due at venue: ${inr(b.balanceAmount)}.`, siteConfig.streetAddress)}
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              className="px-2 text-[13px]"
              aria-label="Add to Google Calendar"
            >
              <CalendarIcon className="size-5" /> Add to calendar
            </ButtonLink>
          </div>
        </div>
      )}
      {confirmed && refundPreview && (
        <CancelBooking bookingCode={code} refund={refundPreview.refund} paid={refundPreview.paid} policy={refundPreview.policy} canCancel={refundPreview.canCancel} verified={verifiedPhone === d.customer.phone} />
      )}
      {!hold && <ButtonLink href="/book" variant={confirmed ? "ghost" : "flood"}>{t("Book another slot")}</ButtonLink>}
      <p className="text-center text-[13px] text-muted">
        Questions? Call <a className="font-semibold text-turf underline" href={`tel:${siteConfig.phoneE164}`}>{siteConfig.phoneDisplay}</a>
      </p>
    </div>
  );
}
