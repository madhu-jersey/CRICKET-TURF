"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ChatIcon } from "@/components/ui/icons";
import { chipClass } from "@/components/booking/chips";
import { FlowBar } from "@/components/booking/flow-bar";
import { useSite, useT, whatsappLink } from "@/components/site/site-context";
import { cn } from "@/lib/utils";
import type { PassTime } from "@/lib/booking/slots";

type Start = { key: string; label: string; range: string; times: PassTime[] };
const H = "text-[13px] font-semibold uppercase text-muted";

/** Picks a daily hour + start date and opens WhatsApp with the request. Nothing is booked or charged here. */
export function PassForm({ starts }: { starts: Start[] }) {
  const t = useT();
  const { phone } = useSite();
  const [startKey, setStartKey] = useState((starts.find((s) => s.times.some((x) => x.free)) ?? starts[0]).key);
  const [time, setTime] = useState<string | null>(null);
  const [paddle, setPaddle] = useState(false);
  const [name, setName] = useState("");
  const start = starts.find((s) => s.key === startKey)!;
  const picked = start.times.find((x) => x.time === time && x.free) ?? null;
  const text = picked
    ? `Hi, I'd like the pickleball monthly pass.\nDaily time: ${picked.label} – ${picked.endLabel}\nDates: ${start.range} (30 days)\nPaddle & ball rental: ${paddle ? "Yes" : "No"}${name.trim() ? `\nName: ${name.trim()}` : ""}\nPlease tell me the price.`
    : "";

  return (
    <>
      <section aria-labelledby="pass-start" className="flex flex-col gap-2">
        <h2 id="pass-start" className={H}>1. {t("Start date")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {starts.map((s) => (
            <button key={s.key} type="button" aria-pressed={s.key === startKey} onClick={() => setStartKey(s.key)} className={cn("tap min-h-14 rounded-xl border px-3 py-2 text-[13px] font-semibold transition", s.key === startKey ? "border-turf bg-turf text-white" : "border-line bg-surface hover:border-turf")}>
              {t(s.label)}
              <span className="block font-normal tabular-nums opacity-90">{s.range}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="pass-time" className="flex flex-col gap-2">
        <h2 id="pass-time" className={H}>2. {t("Choose your fixed daily time")}</h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {start.times.map((x) => (
            <li key={x.time}>
              <button type="button" disabled={!x.free} aria-pressed={x.free ? picked?.time === x.time : undefined} onClick={() => setTime(x.time === time ? null : x.time)} data-pass-time={x.time} className={chipClass(x.free ? (picked?.time === x.time ? "on" : "free") : "off")}>
                <span className={cn("text-[13px] font-semibold tabular-nums", !x.free && !x.started && "line-through")}>{x.label}</span>
                <span className="text-xs">{t(x.free ? "Free" : x.started ? "Started today" : "Taken")}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <label className="tap flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-surface-low p-3.5">
        <span className="text-[15px] font-semibold">{t("Include paddle & ball rental")}</span>
        <input type="checkbox" className="size-6 shrink-0 accent-turf" checked={paddle} onChange={(e) => setPaddle(e.target.checked)} />
      </label>

      <div>
        <label htmlFor="pass-name" className="mb-1 block text-[13px] font-semibold">3. {t("Your name")}</label>
        <Input id="pass-name" autoComplete="name" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Karthik Reddy")} />
      </div>

      <FlowBar>
          <p className="min-w-0 text-xs text-muted" aria-live="polite">
            <strong className="block text-sm font-semibold tabular-nums text-ink">{picked ? `${picked.label} – ${picked.endLabel}` : t("Tap a time above")}</strong>
            <span className="tabular-nums">{start.range}</span>
          </p>
          {picked ? (
            <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer" className={buttonClass("flood", "md", "shrink-0 px-4 text-[13px]")} data-testid="pass-request">
              <ChatIcon className="size-5" /> {t("Request on WhatsApp")}
            </a>
          ) : (
            <button type="button" disabled className={buttonClass("flood", "md", "shrink-0 px-4 text-[13px]")}>
              <ChatIcon className="size-5" /> {t("Request on WhatsApp")}
            </button>
          )}
      </FlowBar>
    </>
  );
}
