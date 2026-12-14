/** Monthly pass sold online: 30 daily bookings that are held, paid, expired and cancelled as one. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { pgErrorCode, schema, setDbOverride, type DB } from "@/db/client";
import { createTestDb } from "../support/test-db";
import { seedDatabase } from "@/db/seed";
import { addDays, istDateKey, istToUtc } from "@/lib/time";
import { flushBackground } from "@/lib/background";
import { listCourts } from "@/lib/booking/data";
import { passAvailability, passInfo } from "@/lib/booking/pass";
import { passPrice } from "@/lib/booking/slots";
import { searchBookings } from "@/lib/admin/reports";
import {
  autoCompleteBookings,
  bookingsForPhone,
  cancelBooking,
  cancelRemainingPassDays,
  confirmPayment,
  createBlocks,
  createOnlineHold,
  createPassHold,
  expireHolds,
  holdResponseFor,
  markBalancePaid,
  sendReminders,
  setBookingOutcome,
} from "@/lib/booking/service";

const NOW = new Date();
const TODAY = istDateKey(NOW);
const START = addDays(TODAY, 1);
const MIN = 60_000;
let db: DB;
let close: (() => Promise<void>) | undefined;
let courts: string[];
let n = 0;

const at = (day: number, time: string) => istToUtc(addDays(START, day - 1), time);
const later = (minutes: number) => new Date(NOW.getTime() + minutes * MIN);
const rowsOf = (code: string) =>
  db
    .select()
    .from(schema.bookings)
    .where(eq(schema.bookings.bookingCode, code))
    .then(([b]) => db.select().from(schema.bookings).where(eq(schema.bookings.passId, b.passId!)).orderBy(schema.bookings.passDay));
const statuses = async (code: string) => [...new Set((await rowsOf(code)).map((r) => r.status))];
const phoneN = () => `+9197${String(20000000 + ++n).slice(-8)}`;
const hold = (over: Partial<Parameters<typeof createPassHold>[0]> = {}, now = NOW) =>
  createPassHold({ start: START, time: "19:00", name: "Pass Player", whatsappOptIn: true, idempotencyKey: `pass-${++n}-${Math.random()}`, phone: phoneN(), ...over }, now);
const pay = (h: { order: { orderId: string; amountPaise: number } | null }, now = NOW) => confirmPayment({ orderId: h.order!.orderId, paymentId: `pay_${++n}`, amountPaise: h.order!.amountPaise, via: "webhook" }, now);
const slot = (courtId: string, date: string, now = NOW) =>
  createOnlineHold({ courtId, date, times: ["19:00"], name: "One Slot", whatsappOptIn: false, idempotencyKey: `one-${++n}-${Math.random()}`, phone: phoneN(), deviceId: null }, now);

beforeEach(async () => {
  await flushBackground();
  await close?.();
  const t = await createTestDb();
  ({ db, close } = t);
  setDbOverride(db);
  await seedDatabase(db, NOW);
  await db.delete(schema.messageLogs);
  await db.delete(schema.payments);
  await db.delete(schema.bookings);
  await db.delete(schema.blockedSlots);
  courts = (await listCourts(db, { activeOnly: true })).filter((c) => c.sport === "PICKLEBALL").map((c) => c.id);
  // One pickleball court unless a test opens the second, so "taken" means taken.
  for (const id of courts.slice(1)) await db.update(schema.courts).set({ isActive: false }).where(eq(schema.courts.id, id));
});

afterAll(async () => {
  await flushBackground();
  await close?.();
  setDbOverride(undefined);
});

describe("pass price", () => {
  const s = { passDayPrice: 9000, passNightPrice: 13000, passAdvance: 2000 };
  it("night starts at 6 PM; the rest is due at the venue", () => {
    expect(passPrice(s, "17:00")).toEqual({ total: 9000, advance: 2000, balance: 7000 });
    expect(passPrice(s, "18:00")).toEqual({ total: 13000, advance: 2000, balance: 11000 });
  });
  it("never asks for more online than the pass costs", () => {
    expect(passPrice({ ...s, passAdvance: 99999 }, "06:00")).toEqual({ total: 9000, advance: 9000, balance: 0 });
  });
});

describe("booking a pass", () => {
  it("holds the hour on all 30 days with the money on day 1, then payment confirms every day", async () => {
    const h = await hold();
    expect(h).toMatchObject({ status: "PENDING_PAYMENT", total: 13000, advance: 2000, balance: 11000, discount: 0 });
    expect(h.order?.amountPaise).toBe(200_000);
    const days = await rowsOf(h.bookingCode);
    expect(days.map((d) => d.passDay)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(days.map((d) => d.startAt.getTime())).toEqual(Array.from({ length: 30 }, (_, i) => at(i + 1, "19:00").getTime()));
    expect(days.reduce((s, d) => s + d.totalAmount, 0)).toBe(13000);

    expect((await pay(h)).outcome).toBe("CONFIRMED");
    expect(await statuses(h.bookingCode)).toEqual(["CONFIRMED"]);
    expect((await pay(h)).outcome).toBe("ALREADY_PROCESSED");
    expect((await passAvailability(START, NOW)).find((x) => x.time === "19:00")?.free).toBe(false);
    await expect(slot(courts[0], addDays(START, 9))).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    await flushBackground();
    const msgs = await db.select().from(schema.messageLogs);
    expect(msgs.filter((m) => m.template === "booking_confirmed")).toHaveLength(1);
    expect(msgs.find((m) => m.template === "booking_confirmed")!.renderedText).toContain("every day");
  });

  it("uses the prices from Settings, not from the browser", async () => {
    await db.update(schema.settings).set({ passDayPrice: 8000, passNightPrice: 12000, passAdvance: 1500 });
    expect(await hold({ time: "07:00" })).toMatchObject({ total: 8000, advance: 1500, balance: 6500 });
  });

  it("is refused when one day is taken, blocked, or the court is closed that weekday", async () => {
    const one = await slot(courts[0], addDays(START, 4));
    await expect(hold()).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    await db.delete(schema.payments);
    await db.delete(schema.bookings).where(eq(schema.bookings.bookingCode, one.bookingCode));
    await createBlocks({ courtId: courts[0], ranges: [{ startAt: at(20, "19:00"), endAt: at(20, "20:00") }], reason: "MAINTENANCE" }, "t", NOW);
    await expect(hold()).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    await db.delete(schema.blockedSlots);
    await db.update(schema.operatingHours).set({ isClosed: true }).where(and(eq(schema.operatingHours.courtId, courts[0]), eq(schema.operatingHours.dayOfWeek, 2)));
    await expect(hold()).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    expect(await db.select().from(schema.bookings)).toHaveLength(0);
  });

  it("uses the next court when the first one is busy", async () => {
    await db.update(schema.courts).set({ isActive: true }).where(eq(schema.courts.id, courts[1]));
    await pay(await hold());
    const second = await hold();
    expect((await rowsOf(second.bookingCode))[0].courtId).toBe(courts[1]);
    await expect(hold()).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  });

  it("starts only today or tomorrow", async () => {
    await expect(hold({ start: addDays(TODAY, 2) })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(hold({ start: addDays(TODAY, -1) })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("the same request twice gives the same pass; another number can't read it", async () => {
    const key = "same-key-123";
    const phone = phoneN();
    const a = await hold({ idempotencyKey: key, phone });
    expect((await hold({ idempotencyKey: key, phone })).bookingCode).toBe(a.bookingCode);
    await expect(hold({ idempotencyKey: key })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("choosing another hour lets go of the unpaid one", async () => {
    const phone = phoneN();
    const a = await hold({ phone });
    const b = await hold({ phone, time: "20:00" });
    expect(await statuses(a.bookingCode)).toEqual(["EXPIRED"]);
    expect(await statuses(b.bookingCode)).toEqual(["PENDING_PAYMENT"]);
    expect((await passAvailability(START, NOW)).find((x) => x.time === "19:00")?.free).toBe(true);
  });

  it("counts as one booking towards the per-number limits, and a blocked number is refused", async () => {
    const phone = phoneN();
    await db.update(schema.settings).set({ maxActiveBookingsPerPhone: 2 });
    await pay(await hold({ phone }));
    await pay(await hold({ phone, time: "20:00" }));
    await expect(hold({ phone, time: "21:00" })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await db.update(schema.customers).set({ isBlocked: true });
    await expect(hold({ phone, time: "21:00" })).rejects.toMatchObject({ code: "NOT_ALLOWED" });
  });

  it("the database itself refuses a second priced day or a half-filled pass column", async () => {
    const h = await hold();
    const [, two] = await rowsOf(h.bookingCode);
    const err = (p: Promise<unknown>) => p.then(() => "ok", (e) => pgErrorCode(e));
    expect(await err(db.update(schema.bookings).set({ totalAmount: 5, balanceAmount: 5 }).where(eq(schema.bookings.id, two.id)))).toBe("23514");
    expect(await err(db.update(schema.bookings).set({ passDay: null }).where(eq(schema.bookings.id, two.id)))).toBe("23514");
  });
});

describe("unpaid and late passes", () => {
  it("all 30 days are free again when the payment time runs out", async () => {
    const h = await hold();
    expect((await passAvailability(START, later(11))).find((x) => x.time === "19:00")?.free).toBe(true);
    expect(await expireHolds(later(11))).toBe(30);
    expect(await statuses(h.bookingCode)).toEqual(["EXPIRED"]);
    expect((await pay(h, later(12))).outcome).toBe("CONFIRMED_LATE");
    expect(await statuses(h.bookingCode)).toEqual(["CONFIRMED"]);
  });

  it.each([false, true])("late payment after ONE day was sold to someone else: nothing is kept, the money goes back (cron ran: %s)", async (cron) => {
    const h = await hold();
    if (cron) await expireHolds(later(11));
    const other = await slot(courts[0], addDays(START, 6), later(11));
    expect((await rowsOf(h.bookingCode))[0].status).toBe(cron ? "EXPIRED" : "PENDING_PAYMENT");
    expect((await pay(h, later(12))).outcome).toBe("REFUND_SLOT_TAKEN");
    await flushBackground();
    const days = await rowsOf(h.bookingCode);
    expect(days[0]).toMatchObject({ status: "REFUNDED", refundAmount: 2000 });
    expect([...new Set(days.slice(1).map((d) => d.status))]).toEqual(["CANCELLED"]);
    const [p] = await db.select().from(schema.payments).where(eq(schema.payments.bookingId, days[0].id));
    expect(p).toMatchObject({ status: "REFUNDED", refundAmount: 2000 });
    const [o] = await db.select().from(schema.bookings).where(eq(schema.bookings.bookingCode, other.bookingCode));
    expect(o.status).toBe("PENDING_PAYMENT");
  });

  it("late payment after the owner blocked one day is refunded too, even if the cron hasn't run", async () => {
    const h = await hold();
    await createBlocks({ courtId: courts[0], ranges: [{ startAt: at(3, "19:00"), endAt: at(3, "20:00") }], reason: "TOURNAMENT" }, "t", later(11));
    expect((await pay(h, later(12))).outcome).toBe("REFUND_SLOT_TAKEN");
    expect((await rowsOf(h.bookingCode)).some((d) => d.status === "CONFIRMED")).toBe(false);
  });

  it("only day 1 can be paid for", async () => {
    const [, two] = await rowsOf((await hold()).bookingCode);
    await expect(holdResponseFor(two.bookingCode, null, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("cancelling a pass", () => {
  it("the customer can't cancel it online, not even with a fresh code", async () => {
    const h = await hold();
    await pay(h);
    for (const d of (await rowsOf(h.bookingCode)).slice(0, 2)) {
      await expect(cancelBooking({ bookingId: d.id, actor: "c", by: "CUSTOMER", refund: { mode: "POLICY" }, freshOtp: true }, NOW)).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    }
    expect(await statuses(h.bookingCode)).toEqual(["CONFIRMED"]);
  });

  it("the venue cancelling day 1 cancels everything; the owner decides the refund", async () => {
    const h = await hold();
    await pay(h);
    const [one] = await rowsOf(h.bookingCode);
    expect(await cancelBooking({ bookingId: one.id, actor: "o", by: "ADMIN", refund: { mode: "FULL" } }, NOW)).toMatchObject({ status: "REFUNDED", refunded: 2000 });
    expect((await rowsOf(h.bookingCode)).filter((d) => d.status === "CANCELLED")).toHaveLength(29);
    expect((await passAvailability(START, NOW)).find((x) => x.time === "19:00")?.free).toBe(true);
  });

  it("the venue can free one day, or stop the rest, without touching the money", async () => {
    const h = await hold();
    await pay(h);
    const days = await rowsOf(h.bookingCode);
    await cancelBooking({ bookingId: days[9].id, actor: "o", by: "ADMIN", refund: { mode: "FULL" } }, NOW);
    expect(await passInfo(days[0].passId!, NOW)).toMatchObject({ leadCode: h.bookingCode, daysLeft: 29, balance: 11000, balancePaid: false });
    const day6 = new Date(at(6, "19:00").getTime() + 10 * MIN); // during day 6
    expect(await cancelRemainingPassDays(days[5].id, "o", day6)).toBe(23);
    const after = await rowsOf(h.bookingCode);
    expect(after.slice(0, 6).every((d) => d.status === "CONFIRMED")).toBe(true);
    expect(after.slice(6).every((d) => d.status === "CANCELLED")).toBe(true);
    const [p] = await db.select().from(schema.payments).where(eq(schema.payments.bookingId, days[0].id));
    expect(p.refundAmount).toBe(0);
    await expect(cancelRemainingPassDays(days[5].id, "o", day6)).rejects.toMatchObject({ code: "NOT_ALLOWED" });
  });
});

describe("a running pass", () => {
  it("takes the balance after day 1, sends one reminder, and missed days never block the number", async () => {
    const phone = phoneN();
    const h = await hold({ phone });
    await pay(h);
    expect(await sendReminders(new Date(at(1, "19:00").getTime() - 60 * MIN))).toBe(1);
    expect(await sendReminders(new Date(at(2, "19:00").getTime() - 60 * MIN))).toBe(0);
    const day5 = at(5, "22:00");
    const days = await rowsOf(h.bookingCode);
    for (const d of days.slice(1, 5)) await setBookingOutcome(d.id, "NO_SHOW", "staff", day5);
    const [c] = await db.select().from(schema.customers).where(eq(schema.customers.phone, phone));
    expect(c.isBlocked).toBe(false);
    await autoCompleteBookings(at(2, "10:00"));
    await markBalancePaid(days[0].id, "UPI", "staff", day5);
    const [one] = await rowsOf(h.bookingCode);
    expect(one).toMatchObject({ status: "COMPLETED" });
    expect(one.balancePaidAt).not.toBeNull();
  });

  it("is one row in My bookings and in the admin list, with its days left", async () => {
    const phone = phoneN();
    const h = await hold({ phone });
    await pay(h);
    const mine = await bookingsForPhone(phone);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ bookingCode: h.bookingCode, passDaysLeft: 30, totalAmount: 13000 });
    expect((await searchBookings({})).rows.map((r) => r.code)).toEqual([h.bookingCode]);
    const [, two] = await rowsOf(h.bookingCode);
    expect((await searchBookings({ q: two.bookingCode })).rows.map((r) => r.code)).toContain(two.bookingCode);
  });
});
