import "server-only";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { listCourts } from "@/lib/booking/data";
import { generateSlots, passTimes, PASS_DAYS, type PassTime } from "@/lib/booking/slots";
import { addDays, dayOfWeek, istToUtc } from "@/lib/time";

/**
 * Daily pickleball hours that one court can still give every day for 30 days from `startKey`.
 * Read live from bookings, blocked slots and opening hours. The pass itself is agreed with the venue on
 * WhatsApp (nothing is held or charged here); the owner then locks the hour with a repeating block.
 */
export async function passAvailability(startKey: string, now = new Date()): Promise<PassTime[]> {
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
      .where(and(inArray(schema.bookings.courtId, ids), lt(schema.bookings.startAt, to), gt(schema.bookings.endAt, from), eq(schema.bookings.status, "CONFIRMED"))),
  ]);
  return passTimes(
    courts.map((c) =>
      days.map((dateKey) =>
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
    ),
  );
}
