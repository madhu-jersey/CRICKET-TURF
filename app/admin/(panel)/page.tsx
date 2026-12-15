import { and, asc, eq, gt, gte, inArray, lt, or } from "drizzle-orm";
import { requireAdminPage } from "@/lib/auth/admin";
import { getDb, schema } from "@/db/client";
import { addDays, isValidDateKey, istDateKey, istToUtc } from "@/lib/time";
import { refundsNeedingAttention } from "@/lib/booking/service";
import { RefundAttention } from "@/components/admin/refund-attention";
import { Alert } from "@/components/ui/field";
import { TodayBoard, type TodayRow } from "@/components/admin/today-board";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { admin } = await requireAdminPage("STAFF");
  const sp = await searchParams;
  const now = new Date();
  const today = istDateKey(now);
  const date = sp.date && isValidDateKey(sp.date) ? sp.date : today;
  const db = await getDb();
  const b = schema.bookings;

  const [rows, refunds] = await Promise.all([
    db
      .select({
        id: b.id,
        code: b.bookingCode,
        startAt: b.startAt,
        endAt: b.endAt,
        status: b.status,
        source: b.source,
        total: b.totalAmount,
        balance: b.balanceAmount,
        balancePaidAt: b.balancePaidAt,
        passDay: b.passDay,
        name: schema.customers.name,
        phone: schema.customers.phone,
        court: schema.courts.name,
      })
      .from(b)
      .innerJoin(schema.customers, eq(b.customerId, schema.customers.id))
      .innerJoin(schema.courts, eq(b.courtId, schema.courts.id))
      .where(
        and(
          gte(b.startAt, istToUtc(date, 0)),
          lt(b.startAt, istToUtc(addDays(date, 1), 0)),
          or(inArray(b.status, ["CONFIRMED", "COMPLETED", "NO_SHOW"]), and(eq(b.status, "PENDING_PAYMENT"), gt(b.holdExpiresAt, now))),
        ),
      )
      .orderBy(asc(b.startAt), asc(schema.courts.sortOrder)),
    admin.role === "OWNER" ? refundsNeedingAttention() : Promise.resolve([]),
  ]);
  const list: TodayRow[] = rows.map((r) => ({
    id: r.id,
    code: r.code,
    startAt: r.startAt.toISOString(),
    endAt: r.endAt.toISOString(),
    status: r.status,
    source: r.source,
    // Days 2–30 of a monthly pass carry no money; its balance is collected on day 1.
    due: r.passDay && r.passDay > 1 ? 0 : r.balancePaidAt ? 0 : r.balance,
    paid: !!r.balancePaidAt || r.balance === 0,
    passDay: r.passDay,
    name: r.name,
    phone: r.phone,
    court: r.court,
  }));

  return (
    <>
      {sp.denied && <Alert tone="warn" className="mb-4">That page is for the owner only.</Alert>}
      {admin.role === "OWNER" && <RefundAttention rows={refunds.map((r) => ({ ...r, since: r.since ? r.since.toISOString() : null }))} />}
      <TodayBoard date={date} today={today} rows={list} role={admin.role} />
    </>
  );
}
