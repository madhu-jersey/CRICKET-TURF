import Image from "next/image";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { siteConfig, type SportKey } from "@/config/site";
import { getDb, schema } from "@/db/client";
import { listCourts, nextFreeSlots, startingPrices, getSettings } from "@/lib/booking/data";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { ArrowRightIcon, BoltIcon, BulbIcon, CallIcon, ChatIcon, CheckIcon, ChevronDownIcon, ClockIcon, CricketIcon, DropIcon, GiftIcon, MapIcon, ParkingIcon, SeatIcon, WashIcon } from "@/components/ui/icons";
import { chipClass } from "@/components/booking/chips";
import { JsonLd } from "@/components/site/json-ld";
import { formatMinutes, istDateKey, timeToMinutes } from "@/lib/time";
import { inr } from "@/lib/utils";
import { policySummary } from "@/lib/policy";
import { getT } from "@/lib/lang-server";

const AMENITY_ICON: Record<string, typeof CheckIcon> = { "LED floodlights": BulbIcon, "Free parking": ParkingIcon, "Drinking water": DropIcon, Washrooms: WashIcon, "Equipment on rent": CricketIcon, Seating: SeatIcon };
const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent("Hi, I'd like to book a slot.")}`;

export const dynamic = "force-dynamic";

async function pricingTable() {
  const db = await getDb();
  const courts = await listCourts(db, { activeOnly: true });
  const rules = await db.select().from(schema.pricingRules).orderBy(asc(schema.pricingRules.startTime));
  const out: { sport: SportKey; rows: { label: string; night: boolean; weekday?: number; weekend?: number }[] }[] = [];
  for (const sport of ["CRICKET", "PICKLEBALL"] as SportKey[]) {
    const court = courts.find((c) => c.sport === sport);
    if (!court) continue;
    const r = rules.filter((x) => x.courtId === court.id);
    const bands = [...new Set(r.filter((x) => x.dayType === "WEEKDAY").map((x) => `${x.startTime}-${x.endTime}`))];
    out.push({
      sport,
      rows: bands.map((band) => {
        const [s, e] = band.split("-");
        const wkEnd = r.find((x) => x.dayType === "WEEKEND" && timeToMinutes(x.startTime) <= timeToMinutes(s) && timeToMinutes(s) < timeToMinutes(x.endTime));
        return {
          night: timeToMinutes(s) >= 18 * 60,
          label: `${timeToMinutes(s) >= 18 * 60 ? "Night" : "Day"} · ${formatMinutes(timeToMinutes(s))} – ${formatMinutes(timeToMinutes(e) % 1440 || 1440).replace("12:00 AM", "Midnight")}`,
          weekday: r.find((x) => x.dayType === "WEEKDAY" && x.startTime === s)?.pricePerSlot,
          weekend: wkEnd?.pricePerSlot,
        };
      }),
    });
  }
  return out;
}

export default async function HomePage() {
  const db = await getDb();
  const [cricketFree, pickleFree, prices, table, featured, settings] = await Promise.all([
    nextFreeSlots("CRICKET", 6),
    nextFreeSlots("PICKLEBALL", 6),
    startingPrices(),
    pricingTable(),
    db.select().from(schema.galleryImages).where(eq(schema.galleryImages.isFeatured, true)).orderBy(asc(schema.galleryImages.sortOrder)).limit(6),
    getSettings(),
  ]);
  const todayKey = istDateKey(new Date());
  const advanceText = settings.advanceType === "FIXED" ? inr(settings.advanceValue) : `${settings.advanceValue}%`;
  const { t } = await getT();
  const nightPrice = (sport: SportKey) => table.find((x) => x.sport === sport)?.rows.find((r) => r.night)?.weekday;
  const h2 = "font-display text-2xl font-bold uppercase leading-tight";

  return (
    <>
      <JsonLd address={settings.address} phone={settings.phone} />
      {/* Hero */}
      <section className="on-turf relative h-[22rem] overflow-hidden bg-turf text-white md:h-[26rem]">
        <Image src={siteConfig.images.hero} alt="Floodlit ground at night" fill priority sizes="100vw" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-turf via-turf/75 to-turf/20" />
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-5xl flex-col gap-3 px-4 pb-5 md:pb-8">
          <p className="flex flex-wrap gap-1.5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-mint-ink"><MapIcon className="size-3.5" /> {siteConfig.city}, {siteConfig.region}</span>
            <span className="rounded-full bg-turf-2 px-2.5 py-1 tabular-nums">{t("Open daily")} · 6 AM – 11 PM</span>
          </p>
          <h1 className="font-display text-[2rem] font-extrabold uppercase leading-[1.12] text-balance md:text-[2.75rem]">
            {siteConfig.name} — <span className="text-flood">{t("Play under floodlights")}</span>
          </h1>
          {settings.newCustomerDiscountPercent > 0 && (
            <p className="flex items-center gap-2 text-sm font-semibold"><GiftIcon className="size-5 text-flood" /> {t("New player? {n}% off your first booking", { n: settings.newCustomerDiscountPercent })}</p>
          )}
          <ButtonLink href="/book" size="md" className="w-full sm:w-auto sm:self-start sm:px-8"><BoltIcon className="size-5" /> {t("Book a slot")}</ButtonLink>
        </div>
      </section>

      <div className="mx-auto flex max-w-5xl flex-col gap-9 px-4 py-6">
        {/* Sports */}
        <section aria-labelledby="sports-heading" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="sports-heading" className={h2}>{t("Choose your court")}</h2>
            <span className="text-xs text-muted">{t("Book in under 60 sec")}</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {([["CRICKET", cricketFree], ["PICKLEBALL", pickleFree]] as const).map(([sport, free]) => {
              const s = siteConfig.sports[sport];
              const cricket = sport === "CRICKET";
              const night = nightPrice(sport);
              return (
                <article key={sport} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-md">
                  <div className="relative h-44">
                    <Image src={cricket ? siteConfig.images.cricketCard : siteConfig.images.pickleballCard} alt={cricket ? "Batter playing a shot" : "Pickleball paddles and balls"} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
                    <span className="absolute left-3 top-3 rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-mint-ink">{s.courtSize}</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-2xl font-bold leading-tight">{t(s.label)}</h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">{s.blurb}</p>
                      </div>
                      <p className="shrink-0 text-right tabular-nums">
                        <strong className="block font-semibold text-turf">{prices[sport] ? t("from {price}/hr", { price: inr(prices[sport]!) }) : "—"}</strong>
                        {night && <span className="text-xs text-muted">{t("Night: {price}/hr", { price: inr(night) })}</span>}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><span aria-hidden className="size-2 rounded-full bg-flood-dim" /> {t("Free right now")} · {t(free.dateKey === todayKey ? "today" : "tomorrow")}</p>
                      {free.items.length === 0 ? (
                        <p className="mt-2 text-sm text-muted">{t("Fully booked for now — check other dates.")}</p>
                      ) : (
                        <ul className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
                          {free.items.map(({ court, slot }) => (
                            <li key={slot.startAt}>
                              <Link href={`/book?sport=${s.slug}&court=${court.id}&date=${free.dateKey}&time=${slot.time}`} className={chipClass("free") + " min-w-[84px]"}>
                                <span className="text-[13px] font-semibold tabular-nums">{slot.label}</span>
                                <span className="text-xs text-muted">{inr(slot.price)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
                      {cricket ? (
                        <span className="text-xs text-muted">{t("Advance: {amount}", { amount: advanceText })}</span>
                      ) : (
                        <Link href="/pass" className="flex min-h-11 items-center gap-1 text-[13px] font-semibold text-turf underline">{t("Monthly pass")} <ArrowRightIcon className="size-4" /></Link>
                      )}
                      <ButtonLink href={`/book?sport=${s.slug}`}>{t(cricket ? "Book cricket" : "Book pickleball")}</ButtonLink>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Quick info */}
        <section aria-labelledby="info-heading" className="flex flex-col gap-3 rounded-2xl bg-surface-mid p-4">
          <h2 id="info-heading" className="font-display text-xl font-bold uppercase">{t("Venue quick info")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-xl bg-surface p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-mint-ink"><ClockIcon className="size-5" /></span>
              <p className="text-[13px] font-semibold">{t("Open daily")}<span className="block text-xs font-normal text-muted">6 AM – 11 PM</span></p>
            </div>
            <a href={siteConfig.directionsUrl} target="_blank" rel="noopener noreferrer" className="tap flex items-center gap-3 rounded-xl bg-surface p-3 transition hover:bg-surface-low">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-mint-ink"><MapIcon className="size-5" /></span>
              <span className="text-[13px] font-semibold">{settings.address}<span className="block text-xs font-normal text-turf underline">{t("Tap for Google Maps")}</span></span>
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <a href={`tel:${settings.phone}`} className={buttonClass("outline", "md", "text-[13px]")}><CallIcon className="size-5 text-turf" /> {t("Call venue")}</a>
            <a href={whatsappLink(settings.phone)} target="_blank" rel="noopener noreferrer" className={buttonClass("dark", "md", "text-[13px]")}><ChatIcon className="size-5" /> WhatsApp</a>
          </div>
        </section>

        {/* Gallery */}
        <section aria-labelledby="gallery-heading" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="gallery-heading" className={h2}>{t("Ground gallery")}</h2>
            <Link href="/gallery" className="flex min-h-11 items-center gap-1 text-[13px] font-semibold text-turf underline">{t("See all photos")} <ArrowRightIcon className="size-4" /></Link>
          </div>
          <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4">
            {featured.map((g) => (
              <li key={g.id} className="w-72 shrink-0 snap-start overflow-hidden rounded-2xl bg-surface-low">
                <Link href="/gallery" className="block">
                  <span className="relative block h-44"><Image src={g.url} alt="" fill sizes="288px" className="object-cover" /></span>
                  <span className="block truncate p-2.5 text-xs text-muted">{g.alt}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Pricing */}
        <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-20">
          <h2 id="pricing-heading" className={h2}>{t("Pricing")}</h2>
          <p className="mt-1 text-sm text-muted">{t("Per hour. Pay {amount} online and the balance at the venue.", { amount: advanceText })}</p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {table.map((p) => (
              <div key={p.sport} className="overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-left">
                  <caption className="bg-turf px-4 py-2.5 text-left font-display text-lg font-bold uppercase text-white">{t(siteConfig.sports[p.sport].label)}</caption>
                  <thead>
                    <tr className="border-b border-line text-xs text-muted">
                      <th scope="col" className="px-4 py-2 font-semibold">{t("Time")}</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">{t("Mon–Fri")}</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">{t("Sat–Sun")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.rows.map((r) => (
                      <tr key={r.label} className="border-b border-surface-high last:border-0">
                        <th scope="row" className="px-4 py-3 text-[13px] font-semibold">{r.label}</th>
                        <td className="px-2 py-3 text-right font-semibold tabular-nums">{r.weekday ? inr(r.weekday) : "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.weekend ? inr(r.weekend) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>

        {/* Amenities */}
        <section aria-labelledby="amenities-heading" className="flex flex-col gap-3">
          <h2 id="amenities-heading" className={h2}>{t("At the ground")}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {siteConfig.amenities.map((a) => {
              const Icon = AMENITY_ICON[a.title] ?? CheckIcon;
              return (
                <li key={a.title} className="flex items-start gap-2.5 rounded-xl bg-surface-low p-3">
                  <Icon className="size-6 shrink-0 text-turf" />
                  <p className="text-[13px] font-semibold">{a.title}<span className="block text-xs font-normal text-muted">{a.text}</span></p>
                </li>
              );
            })}
          </ul>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-heading" className="flex flex-col gap-3">
          <h2 id="faq-heading" className={h2}>{t("Quick FAQ")}</h2>
          <div className="flex flex-col gap-2">
            {siteConfig.faqs.map((f) => (
              <details key={f.q} className="group rounded-xl bg-surface-low">
                <summary className="tap flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDownIcon className="size-5 shrink-0 text-turf transition group-open:rotate-180" />
                </summary>
                <p className="px-3.5 pb-3.5 text-sm leading-relaxed text-muted">{f.a === "POLICY" ? `Yes. ${policySummary(settings)}` : f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
