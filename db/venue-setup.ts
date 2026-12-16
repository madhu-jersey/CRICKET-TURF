/**
 * Venue setup for a live database: sports, courts, opening hours, starting prices and the business
 * details from config/site.ts. No demo logins, customers, bookings, holidays or photos.
 * Runs only on an empty database (no sports yet); the owner then adjusts everything in the admin.
 *
 *   DATABASE_URL=… npm run venue:setup
 */
import { count } from "drizzle-orm";
import type { DB } from "./client";
import * as schema from "./schema";
import { siteConfig } from "../config/site";
import type { PricingRuleLite } from "../lib/pricing";

export async function setupVenue(db: DB) {
  const [{ n }] = await db.select({ n: count() }).from(schema.sports);
  if (n > 0) return null;
  return db.transaction(async (tx) => {
    const [cricket, pickle] = await tx
      .insert(schema.sports)
      .values([
        { name: "CRICKET", description: siteConfig.sports.CRICKET.blurb, slotDurationMinutes: 60, sortOrder: 1 },
        { name: "PICKLEBALL", description: siteConfig.sports.PICKLEBALL.blurb, slotDurationMinutes: 60, sortOrder: 2 },
      ])
      .returning();
    const courts = await tx
      .insert(schema.courts)
      .values([
        { sportId: cricket.id, name: "Box Cricket Arena", sortOrder: 1 },
        { sportId: pickle.id, name: "Pickleball Court 1", sortOrder: 2 },
        { sportId: pickle.id, name: "Pickleball Court 2", sortOrder: 3 },
      ])
      .returning();
    await tx.insert(schema.operatingHours).values(courts.flatMap((c) => Array.from({ length: 7 }, (_, d) => ({ courtId: c.id, dayOfWeek: d, openTime: "06:00", closeTime: "23:00" }))));
    const rules = (day: number, night: number, bump: number): PricingRuleLite[] =>
      (["WEEKDAY", "WEEKEND", "HOLIDAY"] as const).flatMap((dayType) => [
        { dayType, startTime: "06:00", endTime: "18:00", pricePerSlot: day + (dayType === "WEEKDAY" ? 0 : bump) },
        { dayType, startTime: "18:00", endTime: "24:00", pricePerSlot: night + (dayType === "WEEKDAY" ? 0 : bump) },
      ]);
    await tx.insert(schema.pricingRules).values(courts.flatMap((c, i) => (i === 0 ? rules(800, 1200, 200) : rules(400, 600, 200)).map((r) => ({ ...r, courtId: c.id }))));
    await tx
      .insert(schema.settings)
      .values({
        id: 1,
        advanceType: "FIXED",
        advanceValue: 300,
        holdMinutes: 10,
        refundCutoffHours: 2,
        refundPercentBeforeCutoff: 100,
        maxDaysAhead: 14,
        businessName: siteConfig.name,
        address: `${siteConfig.streetAddress}, ${siteConfig.region} ${siteConfig.postalCode}`,
        mapLink: siteConfig.mapLink,
        phone: siteConfig.phoneE164,
        ownerAlertPhone: siteConfig.phoneE164,
      })
      .onConflictDoNothing();
    return { sports: 2, courts: courts.length };
  });
}
