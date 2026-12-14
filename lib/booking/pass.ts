import "server-only";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { listCourts } from "@/lib/booking/data";
import { generateSlots, passTimes, PASS_DAYS, type PassTime, type Slot } from "@/lib/booking/slots";
import { addDays, dayOfWeek, formatDateShort, istToUtc } from "@/lib/time";

const DAY_MS = 24 * 3_600_000;

/** Live slot grid of every pickleball court for the 30 days from `startKey`. */
async function passGrids(startKey: string, now: Date): Promise<{ courtId: string; days: Slot[][] }[]> {
  const db = await getDb();
  const courts = (await listCourts(db, { activeOnly: true })).filter((c) => c.sport === "PICKLEBALL");
  if (!courts.length) return [];
  const ids = courts.map((c) => c.id);
  const days = Array.from({ length: PASS_DAYS }, (_, i) => addDays(startKey, i));
  const from = istToUtc(startKey, 0);
  const to = istToUtc(addDays(startKey, PASS_DAYS), 0);
  const [hours, rules, blocks, bookings] = await Promise.all([
    db.select().from(schema.operatingHours).where(inArray(schema.operatingHours.courtId, ids)),
    db.select().from(schema.pricingRules).where(inArray(schema.pricingRules.courtId, ids)),
    db.select().from(schema.blockedSlots).where(and(inArray(schema.blockedSlots.courtId, ids), lt(schema.blockedSlots.startAt, to), gt(schema.blockedSlots.endAt, from))),
    db
      .select({ courtId: schema.bookings.courtId, startAt: schema.bookings.startAt, endAt: schema.bookings.endAt, status: schema.bookings.status, holdExpiresAt: schema.bookings.holdExpiresAt })
      .from(schema.bookings)
      // generateSlots ignores holds that have run out.
      .where(and(inArray(schema.bookings.courtId, ids), lt(schema.bookings.startAt, to), gt(schema.bookings.endAt, from), inArray(schema.bookings.status, ["CONFIRMED", "PENDING_PAYMENT"]))),
  ]);
  return courts.map((c) => ({
    courtId: c.id,
    days: days.map((dateKey) =>
      generateSlots({
        dateKey,
        hours: hours.find((h) => h.courtId === c.id && h.dayOfWeek === dayOfWeek(dateKey)) ?? null,
        slotMinutes: c.slotMinutes,
        rules: rules.filter((r) => r.courtId === c.id),
        dayType: "WEEKDAY",
        now,
        blocks: blocks.filter((b) => b.courtId === c.id),
        bookings: bookings.filter((b) => b.courtId === c.id),
      }),
    ),
  }));
}

/** Daily pickleball hours that one court can still give every day for 30 days from `startKey`. */
export async function passAvailability(startKey: string, now = new Date()): Promise<PassTime[]> {
  return passTimes((await passGrids(startKey, now)).map((c) => c.days));
}

/** Courts that have `time` free on all 30 days, with the exact range of each day. */
export async function passCourts(startKey: string, time: string, now = new Date()) {
  return (await passGrids(startKey, now))
    .map((c) => ({
      courtId: c.courtId,
      days: c.days
        .map((d) => d.find((s) => s.time === time && s.state === "AVAILABLE"))
        .filter((s): s is Slot => !!s)
        .map((s) => ({ startAt: new Date(s.startAt), endAt: new Date(s.endAt) })),
    }))
    .filter((c) => c.days.length === PASS_DAYS);
}

/** "15 Dec – 13 Jan, every day", from the start of the first day (India has no clock changes). */
export const passDates = (firstStart: Date) => `${formatDateShort(firstStart)} – ${formatDateShort(new Date(firstStart.getTime() + (PASS_DAYS - 1) * DAY_MS))}, every day`;

/** The pass a booking belongs to: its first day (which holds the money) and how much is left to play. */
export async function passInfo(passId: string, now = new Date()) {
  const db = await getDb();
  const days = await db
    .select({ id: schema.bookings.id, code: schema.bookings.bookingCode, startAt: schema.bookings.startAt, endAt: schema.bookings.endAt, status: schema.bookings.status, balance: schema.bookings.balanceAmount, balancePaidAt: schema.bookings.balancePaidAt })
    .from(schema.bookings)
    .where(eq(schema.bookings.passId, passId))
    .orderBy(schema.bookings.passDay);
  const first = days[0];
  return {
    leadId: first.id,
    leadCode: first.code,
    dates: passDates(first.startAt),
    balance: first.balance,
    balancePaid: !!first.balancePaidAt || first.balance === 0,
    daysLeft: days.filter((d) => d.status === "CONFIRMED" && d.endAt > now).length,
    /** Paid days after the first that haven't started: what stopping the pass would free. */
    daysToCancel: days.slice(1).filter((d) => d.status === "CONFIRMED" && d.startAt > now).length,
  };
}
