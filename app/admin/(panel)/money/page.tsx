import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/admin";
import { overview } from "@/lib/admin/reports";
import { Card, PageHeader } from "@/components/admin/shell";
import { formatTimeRange, formatDateShort, istToUtc, formatWeekday } from "@/lib/time";
import { inr } from "@/lib/utils";
import { refundsNeedingAttention } from "@/lib/booking/service";
import { RefundAttention } from "@/components/admin/refund-attention";

export const metadata = { title: "Money" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function MoneyPage() {
  await requireAdminPage("OWNER");
  const [o, refunds] = await Promise.all([overview(), refundsNeedingAttention()]);
  const maxRev = Math.max(1, ...o.revenueByDay.map((d) => d.advance + d.balance));
  const maxHeat = Math.max(1, ...o.heat.flat());
  const weekTotal = o.revenueByDay.reduce((s, d) => s + d.advance + d.balance, 0);

  return (
    <>
      <PageHeader title="Money" sub="What came in, and what is still to collect.">
        <a href="/api/admin/bookings/export" className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-bold md:min-h-0 md:py-2">Download spreadsheet</a>
      </PageHeader>

      <RefundAttention rows={refunds.map((r) => ({ ...r, since: r.since ? r.since.toISOString() : null }))} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><p className="text-sm text-muted">Bookings today</p><p className="mt-1 font-display text-4xl font-semibold" data-testid="kpi-today">{o.todayCount}</p></Card>
        <Card><p className="text-sm text-muted">Revenue today</p><p className="mt-1 font-display text-4xl font-semibold">{inr(o.todayAdvance + o.todayBalance)}</p><p className="text-xs text-muted">{inr(o.todayAdvance)} advance · {inr(o.todayBalance)} balance</p></Card>
        <Card><p className="text-sm text-muted">Last 7 days</p><p className="mt-1 font-display text-4xl font-semibold">{inr(weekTotal)}</p></Card>
        <Card>
          <p className="text-sm text-muted">Occupancy today</p>
          <ul className="mt-2 space-y-1.5">
            {o.occupancy.map((c) => (
              <li key={c.court} className="text-xs">
                <div className="flex justify-between"><span>{c.court}</span><span className="font-bold">{c.pct}%</span></div>
                <div className="mt-0.5 h-1.5 rounded-full bg-surface-low"><div className="h-full rounded-full bg-coal-2" style={{ width: `${Math.min(100, c.pct)}%` }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Money in — last 7 days">
          <figure>
            <div className="flex h-48 items-end gap-2" role="img" aria-label={`Revenue for the last 7 days, total ${inr(weekTotal)}`}>
              {o.revenueByDay.map((d) => {
                const total = d.advance + d.balance;
                return (
                  <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-[11px] font-semibold tabular-nums text-muted">{total ? `₹${(total / 1000).toFixed(1)}k` : ""}</span>
                    <div className="flex w-full max-w-12 flex-col justify-end overflow-hidden rounded-t-md" style={{ height: `${(total / maxRev) * 80}%`, minHeight: total ? 4 : 0 }} title={`${d.date}: ${inr(total)}`}>
                      <div className="bg-amber" style={{ flex: d.balance || 0.0001 }} />
                      <div className="bg-coal-2" style={{ flex: d.advance || 0.0001 }} />
                    </div>
                    <span className="text-[11px] text-muted">{formatWeekday(istToUtc(d.date, 720))}</span>
                  </div>
                );
              })}
            </div>
            <figcaption className="mt-3 flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-coal-2" />Advance (online/at booking)</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber" />Balance at venue</span>
            </figcaption>
          </figure>
        </Card>
        <Card title="Still to collect at the venue">
          {o.upcoming.length === 0 && <p className="text-sm text-muted">Nothing to collect. Every booking is paid.</p>}
          <ul className="divide-y divide-line">
            {o.upcoming.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">{b.name}</p>
                  <p className="text-muted">{b.court} · {formatDateShort(b.startAt)}, {formatTimeRange(b.startAt, b.endAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-warn">{inr(b.balance)}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/admin" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline md:min-h-0">Open Today →</Link>
        </Card>
      </div>

      <Card title="Busiest hours — last 4 weeks (number of bookings)" className="mt-4">
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-0.5 text-[11px]">
            <thead>
              <tr>
                <th scope="col" className="sr-only">Day</th>
                {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
                  <th key={h} scope="col" className="w-8 font-normal text-muted">{h % 12 === 0 ? 12 : h % 12}{h < 12 ? "a" : "p"}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <tr key={d}>
                  <th scope="row" className="pr-2 text-left font-semibold text-muted">{DAYS[d]}</th>
                  {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => {
                    const v = o.heat[d][h];
                    return (
                      <td key={h} title={`${DAYS[d]} ${h}:00 — ${v} booking${v === 1 ? "" : "s"}`} className="h-6 w-8 rounded text-center tabular-nums" style={{ background: v ? `rgb(26 77 48 / ${0.15 + (v / maxHeat) * 0.85})` : "#f4f4f5", color: v / maxHeat > 0.5 ? "#fff" : "#3f3f46" }}>
                        {v || ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
