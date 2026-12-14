import type { Metadata } from "next";
import Image from "next/image";
import { PassForm } from "@/components/booking/pass-form";
import { ClockIcon } from "@/components/ui/icons";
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
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-36 pt-4">
      <article className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-mid sm:flex-row">
        <div className="relative h-36 shrink-0 sm:h-auto sm:w-44">
          <Image src={siteConfig.images.pickleballCard} alt="Pickleball paddles and balls" fill priority sizes="(min-width: 640px) 176px, 100vw" className="object-cover" />
        </div>
        <div className="flex flex-col gap-1.5 p-4">
          <span className="self-start rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-mint-ink">{t("Fixed time, every day, for 30 days")}</span>
          <h2 className="font-display text-2xl font-bold uppercase leading-tight">{t("Lock your daily court hour")}</h2>
          <p className="text-sm text-muted">{siteConfig.sports.PICKLEBALL.courtSize}. The venue confirms your price and payment on WhatsApp.</p>
        </div>
      </article>
      <p role="note" className="flex items-center gap-2.5 rounded-xl bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
        <ClockIcon className="size-5 shrink-0" /> {t("You can only play during the daily hour you choose below.")}
      </p>
      <PassForm starts={starts} />
    </div>
  );
}
