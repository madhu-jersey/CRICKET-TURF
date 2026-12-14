import type { Metadata } from "next";
import Image from "next/image";
import { PassForm } from "@/components/booking/pass-form";
import { siteConfig } from "@/config/site";
import { passAvailability } from "@/lib/booking/pass";
import { PASS_DAYS } from "@/lib/booking/slots";
import { getT } from "@/lib/lang-server";
import { addDays, formatDateShort, istDateKey, istToUtc } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pickleball monthly pass",
  description: "Lock one pickleball hour every day for 30 days. Pick a free daily time and ask the venue on WhatsApp.",
  alternates: { canonical: "/pass" },
};

export default async function PassPage() {
  const now = new Date();
  const today = istDateKey(now);
  const { t } = await getT();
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
          <p className="leading-relaxed text-muted">{t("Fixed time, every day, for 30 days")}. {siteConfig.sports.PICKLEBALL.courtSize}. The venue confirms your price and payment on WhatsApp.</p>
        </div>
      </article>
      <p role="note" className="-mt-2 text-[15px] text-muted">
        {t("You can only play during the daily hour you choose below.")}
      </p>
      <PassForm starts={starts} />
    </div>
  );
}
