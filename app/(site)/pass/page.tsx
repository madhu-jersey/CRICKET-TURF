import type { Metadata } from "next";
import Image from "next/image";
import { PassForm } from "@/components/booking/pass-form";
import { siteConfig } from "@/config/site";
import { passAvailability } from "@/lib/booking/pass";
import { getSettings } from "@/lib/booking/data";
import { PASS_DAYS } from "@/lib/booking/slots";
import { PASS_POLICY } from "@/lib/policy";
import { inr } from "@/lib/utils";
import { getT } from "@/lib/lang-server";
import { addDays, formatDateShort, istDateKey, istToUtc } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pickleball monthly pass",
  description: "Lock one pickleball hour every day for 30 days. Pick a free daily time, pay a small part online and the rest at the venue.",
  alternates: { canonical: "/pass" },
};

export default async function PassPage() {
  const now = new Date();
  const today = istDateKey(now);
  const [{ t }, settings] = await Promise.all([getT(), getSettings()]);
  const starts = await Promise.all(
    [today, addDays(today, 1)].map(async (key, i) => ({
      key,
      label: i === 0 ? "Today" : "Tomorrow",
      range: `${formatDateShort(istToUtc(key, 720))} – ${formatDateShort(istToUtc(addDays(key, PASS_DAYS - 1), 720))}`,
      times: await passAvailability(key, now),
    })),
  );
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 px-[18px] pb-36 pt-3">
      <article className="flex flex-col gap-5">
        <div className="relative aspect-[16/9] overflow-hidden rounded-3xl">
          <Image src={siteConfig.images.pickleballCard} alt="Pickleball paddles and balls" fill priority sizes="(min-width: 672px) 632px, 100vw" className="object-cover" />
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-2xl font-bold leading-tight text-balance">{t("Lock your daily court hour")}</h2>
          <p className="leading-relaxed text-muted">{t("Fixed time, every day, for 30 days")}. {siteConfig.sports.PICKLEBALL.courtSize}.</p>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {([["Day", "Before 6 PM", settings.passDayPrice], ["Night", "From 6 PM", settings.passNightPrice]] as const).map(([name, when, price]) => (
            <div key={name} className="card p-[18px]">
              <dt className="font-medium">{t(name)}<span className="block text-[13px] font-normal text-muted">{t(when)}</span></dt>
              <dd className="mt-2 font-display text-2xl font-bold tabular-nums">{inr(price)}</dd>
            </div>
          ))}
        </dl>
      </article>
      <p role="note" className="-mt-2 text-[15px] text-muted">
        {t("Pay {amount} online to book. Pay the rest at the venue on the first day.", { amount: inr(settings.passAdvance) })}{" "}
        {t("You can only play during the daily hour you choose below.")}{" "}
        {t("Paddles and balls can be rented at the venue.")}
      </p>
      <PassForm starts={starts} prices={{ passDayPrice: settings.passDayPrice, passNightPrice: settings.passNightPrice, passAdvance: settings.passAdvance }} policy={PASS_POLICY} />
    </div>
  );
}
