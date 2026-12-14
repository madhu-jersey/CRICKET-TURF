import Image from "next/image";
import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { siteConfig, type SportKey } from "@/config/site";
import { getDb, schema } from "@/db/client";
import { listCourts, nextFreeSlots, startingPrices, getSettings } from "@/lib/booking/data";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon, BulbIcon, CallIcon, ChatIcon, CricketIcon, DropIcon, MapIcon, ParkingIcon, PlusIcon, SeatIcon, WashIcon } from "@/components/ui/icons";
import { chipClass } from "@/components/booking/chips";
import { JsonLd } from "@/components/site/json-ld";
import { formatMinutes, istDateKey, timeToMinutes } from "@/lib/time";
import { inr } from "@/lib/utils";
import { policySummary } from "@/lib/policy";
import { getT } from "@/lib/lang-server";

const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent("Hi, I'd like to book a slot.")}`;

export const dynamic = "force-dynamic";

async function pricingTable() {
  const db = await getDb();
  const courts = await listCourts(db, { activeOnly: true });
  const [rules, hours] = await Promise.all([db.select().from(schema.pricingRules).orderBy(asc(schema.pricingRules.startTime)), db.select().from(schema.operatingHours)]);
  const out: { sport: SportKey; rows: { hours: string; night: boolean; weekday?: number; weekend?: number }[] }[] = [];
  for (const sport of ["CRICKET", "PICKLEBALL"] as SportKey[]) {
    const court = courts.find((c) => c.sport === sport);
    if (!court) continue;
    const r = rules.filter((x) => x.courtId === court.id);
    // A price band may run past closing time (until 24:00): show it only until the court closes.
    const closes = Math.max(0, ...hours.filter((h) => h.courtId === court.id && !h.isClosed).map((h) => timeToMinutes(h.closeTime))) || 1440;
    const bands = [...new Set(r.filter((x) => x.dayType === "WEEKDAY").map((x) => `${x.startTime}-${x.endTime}`))];
    out.push({
      sport,
      rows: bands.map((band) => {
        const [s, e] = band.split("-");
        const wkEnd = r.find((x) => x.dayType === "WEEKEND" && timeToMinutes(x.startTime) <= timeToMinutes(s) && timeToMinutes(s) < timeToMinutes(x.endTime));
        return {
          night: timeToMinutes(s) >= 18 * 60,
          hours: `${formatMinutes(timeToMinutes(s))} – ${formatMinutes(Math.min(timeToMinutes(e), closes))}`.replace(/:00/g, ""),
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
  const [cricketFree, pickleFree, prices, table, photos, settings] = await Promise.all([
    nextFreeSlots("CRICKET", 6),
    nextFreeSlots("PICKLEBALL", 6),
    startingPrices(),
    pricingTable(),
    db.select().from(schema.galleryImages).orderBy(desc(schema.galleryImages.isFeatured), asc(schema.galleryImages.sortOrder)).limit(12),
    getSettings(),
  ]);
  const todayKey = istDateKey(new Date());
  const advanceText = settings.advanceType === "FIXED" ? inr(settings.advanceValue) : `${settings.advanceValue}%`;
  const { t } = await getT();
  // Photos already used large on this page are not repeated in the gallery.
  const used: string[] = [siteConfig.images.hero, siteConfig.images.cricketCard, siteConfig.images.pickleballCard];
  const gallery = photos.filter((g) => !used.includes(g.url)).slice(0, 6);
  const free = ([["CRICKET", cricketFree], ["PICKLEBALL", pickleFree]] as const).map(([sport, f]) => ({
    sport,
    day: t(f.dateKey === todayKey ? "Free today" : "Free tomorrow"),
    items: f.items.map(({ court, slot }) => ({ key: court.id + slot.startAt, label: slot.label, price: inr(slot.price), href: `/book?sport=${siteConfig.sports[sport].slug}&court=${court.id}&date=${f.dateKey}&time=${slot.time}` })),
  }));
  // One day for the whole card when both sports agree, otherwise each row says its own.
  const sameDay = cricketFree.dateKey === pickleFree.dateKey;
  const wrap = "mx-auto w-full max-w-6xl px-[18px] md:px-8";
  const h2 = "font-display text-xl font-bold leading-snug md:text-3xl";
  const textLink = "tap inline-flex min-h-11 shrink-0 items-center text-[15px] font-semibold text-brand hover:text-brand-deep";
  const amenityIcons = [BulbIcon, ParkingIcon, DropIcon, WashIcon, CricketIcon, SeatIcon];

  return (
    <div className="flex flex-col gap-10 pb-8 pt-2 md:gap-20 md:pb-24 md:pt-4">
      <JsonLd address={settings.address} phone={settings.phone} />

      <div className={wrap + " grid gap-6 md:gap-8 lg:grid-cols-[1.45fr_1fr]"}>
        <section className="relative isolate flex min-h-44 flex-col items-start justify-center overflow-hidden rounded-3xl px-5 py-6 text-white md:min-h-96 md:px-12 md:py-12 lg:row-span-2">
          <Image src={siteConfig.images.hero} alt="Floodlit ground at night" fill priority sizes="(min-width: 1024px) 900px, 130vw" className="-z-10 object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0b3fb5]/95 from-25% to-[#0b3fb5]/20" />
          <h1 className="font-display max-w-60 text-[1.65rem] font-bold leading-tight text-balance md:max-w-md md:text-5xl md:leading-[1.12]">{t("Play tonight under the lights")}</h1>
          <p className="mt-4 max-w-sm text-lg leading-relaxed max-md:hidden">{t("Box cricket and pickleball in Bhimavaram")}. {t("Floodlit courts, open every day from 6 AM to 11 PM.")}</p>
          {settings.newCustomerDiscountPercent > 0 && (
            <p className="mt-4 rounded-full bg-amber px-4 py-2 text-sm font-semibold leading-tight text-amber-ink md:mt-6 md:text-base">{t("{n}% off first booking", { n: settings.newCustomerDiscountPercent })}</p>
          )}
        </section>

        <section aria-labelledby="sports-heading">
          <h2 id="sports-heading" className="font-display text-lg font-bold leading-snug md:text-xl">{t("What do you want to play?")}</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {free.map(({ sport }) => {
              const s = siteConfig.sports[sport];
              return (
                <Link key={sport} href={`/book?sport=${s.slug}`} className="tap group relative isolate flex h-40 flex-col justify-end overflow-hidden rounded-2xl p-3.5 text-white transition active:scale-[0.98] md:h-48">
                  <Image src={sport === "CRICKET" ? siteConfig.images.cricketCard : siteConfig.images.pickleballCard} alt="" fill sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 70vw" className="-z-10 object-cover transition duration-300 group-hover:scale-105" />
                  <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0a1b3a]/90 to-transparent to-75%" />
                  <span className="text-[17px] font-semibold leading-tight">{t(s.label)}</span>{" "}
                  {prices[sport] && <span className="mt-0.5 text-[15px] font-medium">{t("from {price}/hr", { price: inr(prices[sport]!) })}</span>}
                </Link>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="free-heading" className="card p-[18px]">
          <div className="flex items-center justify-between gap-3">
            <h2 id="free-heading" className="font-display text-[17px] font-semibold">{sameDay ? free[0].day : t("Free right now")}</h2>
            <Link href="/book" className={textLink + " -my-2"}>{t("See all times")}</Link>
          </div>
          {free.map(({ sport, day, items }) => (
            <div key={sport} className="mt-3">
              <h3 className="text-sm text-muted">{t(siteConfig.sports[sport].label)}{!sameDay && `, ${day}`}</h3>
              {items.length ? (
                <ul className="mt-1.5 grid grid-cols-3 gap-2">
                  {items.slice(0, 3).map((x) => (
                    <li key={x.key}>
                      <Link href={x.href} className={chipClass("free")}>
                        <span className="text-[15px] font-semibold">{x.label}</span>
                        <span className="mt-0.5 text-xs font-medium text-muted">{x.price}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1">{t("Fully booked for now — check other dates.")}</p>
              )}
            </div>
          ))}
        </section>
      </div>

      <section id="pricing" aria-labelledby="pricing-heading" className={wrap + " scroll-mt-20"}>
        <h2 id="pricing-heading" className={h2}>{t("Pricing")}</h2>
        <p className="mt-1 text-[15px] text-muted md:text-base">{t("Per hour. Pay {amount} online and the balance at the venue.", { amount: advanceText })}</p>
        <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-2 md:gap-6">
          {table.map((p) => (
            <div key={p.sport} className="card px-[18px] pb-2 pt-[18px] md:px-7 md:pt-6">
              <table className="w-full table-fixed text-left">
                <caption className="pb-3 text-left text-[17px] font-semibold md:text-xl">{t(siteConfig.sports[p.sport].label)}</caption>
                <thead>
                  <tr className="text-sm text-muted">
                    <th scope="col" className="w-[42%] pb-2 font-normal"><span className="sr-only">{t("Time")}</span></th>
                    <th scope="col" className="pb-2 text-right font-normal">{t("Mon–Fri")}</th>
                    <th scope="col" className="pb-2 text-right font-normal">{t("Sat–Sun")}</th>
                  </tr>
                </thead>
                <tbody>
                  {p.rows.map((r) => (
                    <tr key={r.hours} className="border-t border-line">
                      <th scope="row" className="py-3.5 font-medium">{t(r.night ? "Night" : "Day")}<span className="block text-[13px] font-normal text-muted">{r.hours}</span></th>
                      <td className="py-3.5 text-right text-lg font-semibold md:text-xl">{r.weekday ? inr(r.weekday) : "–"}</td>
                      <td className="py-3.5 text-right text-lg font-semibold md:text-xl">{r.weekend ? inr(r.weekend) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        <Link href="/pass" className="tap group mt-4 flex items-center gap-4 rounded-2xl bg-surface-high p-[18px] transition hover:bg-mist md:mt-6 md:px-7">
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold">{t("Monthly pass")}</span>
            <span className="block text-[15px] text-muted">{t("One pickleball hour, every day. From {amount}", { amount: inr(Math.min(settings.passDayPrice, settings.passNightPrice)) })}</span>
          </span>
          <ArrowRightIcon className="size-6 shrink-0 text-brand" />
        </Link>
      </section>

      {gallery.length > 0 && (
        <section aria-labelledby="gallery-heading">
          <div className={wrap + " flex items-center justify-between gap-4"}>
            <h2 id="gallery-heading" className={h2}>{t("Ground gallery")}</h2>
            <Link href="/gallery" className={textLink}>{t("See all photos")}</Link>
          </div>
          <ul className="no-scrollbar mt-3 flex snap-x scroll-px-[18px] gap-3 overflow-x-auto px-[18px] md:mx-auto md:mt-5 md:grid md:max-w-6xl md:grid-cols-3 md:gap-5 md:px-8">
            {gallery.map((g) => (
              <li key={g.id} className="relative h-44 w-[68vw] shrink-0 snap-start overflow-hidden rounded-2xl md:h-60 md:w-auto">
                <Image src={g.url} alt={g.alt} fill sizes="(min-width: 768px) 360px, 80vw" className="object-cover" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="amenities-heading" className={wrap}>
        <h2 id="amenities-heading" className={h2}>{t("At the ground")}</h2>
        <dl className="card mt-4 grid gap-x-10 gap-y-5 p-[18px] sm:grid-cols-2 md:mt-6 md:gap-y-8 md:p-8 lg:grid-cols-3">
          {siteConfig.amenities.map((a, i) => {
            const Icon = amenityIcons[i % amenityIcons.length];
            return (
              <div key={a.title} className="grid grid-cols-[auto_1fr] items-center gap-x-4">
                <dt className="contents font-semibold">
                  <span className="row-span-2 grid size-12 place-items-center rounded-full bg-surface-low text-brand"><Icon className="size-6" /></span>
                  <span className="self-end font-semibold leading-tight">{a.title}</span>
                </dt>
                <dd className="col-start-2 self-start text-[15px] leading-snug text-muted">{a.text}</dd>
              </div>
            );
          })}
        </dl>
      </section>

      <div className={wrap + " grid items-start gap-10 md:grid-cols-[1fr_1.35fr] md:gap-8"}>
        <section aria-labelledby="find-heading">
          <h2 id="find-heading" className={h2}>{t("Find us")}</h2>
          <div className="card mt-4 p-[18px] md:mt-6 md:p-7">
            <p className="leading-relaxed">{settings.address}</p>
            <a href={siteConfig.directionsUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "mt-5 w-full")}><MapIcon className="size-5" /> {t("Get directions")}</a>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <a href={`tel:${settings.phone}`} className={buttonClass("outline", "md", "px-2")}><CallIcon className="size-5" /> {t("Call venue")}</a>
              <a href={whatsappLink(settings.phone)} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "md", "px-2")}><ChatIcon className="size-5" /> WhatsApp</a>
            </div>
          </div>
        </section>
        <section aria-labelledby="faq-heading">
          <h2 id="faq-heading" className={h2}>{t("Quick FAQ")}</h2>
          <div className="card mt-4 px-[18px] md:mt-6 md:px-7">
            {siteConfig.faqs.map((f) => (
              <details key={f.q} className="group border-b border-line last:border-0">
                <summary className="tap flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <PlusIcon className="size-5 shrink-0 text-brand transition group-open:rotate-45" />
                </summary>
                <p className="pb-5 text-[15px] leading-relaxed text-muted">{f.a === "POLICY" ? `Yes. ${policySummary(settings)}` : f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
