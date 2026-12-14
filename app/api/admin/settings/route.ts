import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/errors";
import { adminRoute } from "@/lib/admin/route";
import { getDb, schema } from "@/db/client";
import { getSettings } from "@/lib/booking/data";
import { phoneSchema, sanitizeText } from "@/lib/validation";
import { audit } from "@/lib/audit";
import { invalidateAllAvailability, invalidateCourtConfig } from "@/lib/booking/availability-cache";

const text = (max: number) => z.string().transform(sanitizeText).pipe(z.string().min(2).max(max));

const body = z
  .object({
    advanceType: z.enum(["FIXED", "PERCENT"]),
    advanceValue: z.coerce.number().int().min(0).max(100000),
    holdMinutes: z.coerce.number().int().min(2).max(60),
    cancelCutoffHours: z.coerce.number().int().min(0).max(168),
    refundCutoffHours: z.coerce.number().int().min(0).max(168),
    refundPercentBeforeCutoff: z.coerce.number().int().min(0).max(100),
    refundPercentAfterCutoff: z.coerce.number().int().min(0).max(100),
    maxDaysAhead: z.coerce.number().int().min(1).max(90),
    newCustomerDiscountPercent: z.coerce.number().int().min(0).max(50),
    maxActiveBookingsPerPhone: z.coerce.number().int().min(1).max(20),
    maxBookingsPerPhonePerDay: z.coerce.number().int().min(1).max(50),
    noShowBlockThreshold: z.coerce.number().int().min(0).max(20),
    // Optional so older clients that don't send it leave it unchanged. [SEC-59]
    autoCompleteHours: z.coerce.number().int().min(0).max(72).optional(),
    // Monthly pass. Optional for older clients, like autoCompleteHours.
    passDayPrice: z.coerce.number().int().min(100).max(1_000_000).optional(),
    passNightPrice: z.coerce.number().int().min(100).max(1_000_000).optional(),
    passAdvance: z.coerce.number().int().min(100).max(1_000_000).optional(),
    otpDailyCapNew: z.coerce.number().int().min(10).max(100000),
    otpDailyCapReturning: z.coerce.number().int().min(10).max(100000),
    otpSendPerIpHour: z.coerce.number().int().min(1).max(10000),
    otpVerifyPerIpHour: z.coerce.number().int().min(1).max(10000),
    bookingPerIpHour: z.coerce.number().int().min(1).max(10000),
    cancelPerIpHour: z.coerce.number().int().min(1).max(10000),
    ownerAlertPhone: z.union([phoneSchema, z.literal("")]).transform((v) => v || null),
    businessName: text(80),
    address: text(200),
    mapLink: z.string().trim().url("Enter a full map link starting with https://").max(500),
    phone: phoneSchema,
  })
  .refine((v) => v.advanceType !== "PERCENT" || v.advanceValue <= 100, { message: "Percent advance must be 100 or less", path: ["advanceValue"] })
  .refine((v) => !v.passAdvance || v.passAdvance <= Math.min(v.passDayPrice ?? Infinity, v.passNightPrice ?? Infinity), {
    message: "The part of the pass paid online can't be more than the pass price",
    path: ["passAdvance"],
  });

export const PUT = adminRoute("OWNER", async (req, { admin }) => {
  const b = body.parse(await readJson(req));
  const db = await getDb();
  const before = await getSettings(db);
  await db
    .insert(schema.settings)
    .values({ id: 1, ...b, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.settings.id, set: { ...b, updatedAt: new Date() } });
  await audit(db, { actor: admin.email, action: "settings.update", entity: "Settings", entityId: "1", before, after: b });
  await invalidateAllAvailability(); // e.g. max days ahead [SEC-60]
  return NextResponse.json({ ok: true });
});
