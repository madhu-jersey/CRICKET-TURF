import type { Metadata } from "next";
import { BookingForm } from "@/components/booking/booking-form";
import { policySummary } from "@/lib/policy";
import { getSettings, listCourts } from "@/lib/booking/data";
import { bookableDates } from "@/lib/booking/slots";
import { istDateKey, istToUtc, relativeDayLabel, formatDateShort } from "@/lib/time";
import type { SportKey } from "@/config/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Book a slot",
  description: "Pick a sport, date and time, verify your phone and pay a small advance to confirm your box cricket or pickleball slot.",
  alternates: { canonical: "/book" },
};

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [courts, settings] = await Promise.all([listCourts(undefined, { activeOnly: true }), getSettings()]);
  const now = new Date();
  const today = istDateKey(now);
  const dates = bookableDates(now, settings.maxDaysAhead).map((key) => ({ key, label: relativeDayLabel(key, today), sub: formatDateShort(istToUtc(key, 720)) }));
  const sportParam = one("sport")?.toUpperCase();
  const sport = sportParam === "CRICKET" || sportParam === "PICKLEBALL" ? (sportParam as SportKey) : undefined;
  const time = one("time");

  return (
    <BookingForm
      courts={courts.map((c) => ({ id: c.id, name: c.name, sport: c.sport }))}
      dates={dates}
      settings={{
        advanceType: settings.advanceType,
        advanceValue: settings.advanceValue,
        policy: policySummary(settings),
        holdMinutes: settings.holdMinutes,
        offerPercent: settings.newCustomerDiscountPercent,
      }}
      initial={{ sport, courtId: one("court"), date: one("date"), time: time && /^\d{2}:\d{2}$/.test(time) ? time : undefined }}
    />
  );
}
