"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteConfig } from "@/config/site";
import { buttonClass } from "@/components/ui/button";
import { ArrowLeftIcon, TicketIcon } from "@/components/ui/icons";
import { LangToggle, useT } from "@/components/site/site-context";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group flex min-w-0 items-center gap-2", className)} aria-label={`${siteConfig.name} home`}>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-flood">
        <span className="flex gap-[3px]">
          <span className="h-4 w-[3px] rounded bg-turf" />
          <span className="h-4 w-[3px] rounded bg-turf" />
          <span className="h-4 w-[3px] rounded bg-turf" />
        </span>
      </span>
      <span className="font-display text-lg font-extrabold uppercase leading-none tracking-wide text-white sm:text-xl">
        Boundary<span className="text-flood">Box</span>
        <span className="block text-[11px] font-semibold tracking-[0.32em] text-mist">Arena</span>
      </span>
    </Link>
  );
}

/** Green bar with a back arrow, a title and the language switch; used on every task screen. */
export function TaskHeader({ title, onBack, backLabel, children }: { title: string; onBack?: () => void; backLabel?: string; children?: React.ReactNode }) {
  const t = useT();
  const back = "tap grid size-11 shrink-0 place-items-center rounded-full bg-turf-2 text-white transition hover:bg-pitch-600";
  return (
    <header className="on-turf sticky top-0 z-40 bg-turf text-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          {onBack ? (
            <button type="button" onClick={onBack} className={back} aria-label={backLabel ?? t("Back")}>
              <ArrowLeftIcon className="size-5" />
            </button>
          ) : (
            <Link href="/" className={back} aria-label={`${siteConfig.name} home`}>
              <ArrowLeftIcon className="size-5" />
            </Link>
          )}
          <h1 className="text-center font-display text-xl font-bold uppercase leading-tight">{title}</h1>
          <LangToggle />
        </div>
        {children}
      </div>
    </header>
  );
}

const TASK_TITLES: Record<string, string> = { "/my-bookings": "My bookings", "/pass": "Pickleball monthly pass" };

export function SiteHeader() {
  const pathname = usePathname();
  const t = useT();
  if (pathname === "/book") return null; // the booking form draws its own header with the 3 steps
  if (TASK_TITLES[pathname]) return <TaskHeader title={t(TASK_TITLES[pathname])} />;
  const link = "hidden rounded-xl px-3 py-2 text-sm font-semibold text-mist transition hover:text-white md:block";
  return (
    <header className="on-turf sticky top-0 z-40 bg-turf">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-2">
          <Link href="/#pricing" className={link}>{t("Pricing")}</Link>
          <Link href="/gallery" className={link}>{t("Gallery")}</Link>
          <Link href="/my-bookings" className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-turf-2 px-3 text-[13px] font-semibold text-white transition hover:bg-pitch-600" aria-label={t("My bookings")}>
            <TicketIcon className="size-5" />
            <span className="max-sm:hidden">{t("My bookings")}</span>
          </Link>
          <LangToggle />
          <Link href="/book" className={buttonClass("flood", "sm", "px-4 max-md:hidden md:min-h-11")}>{t("Book now")}</Link>
        </nav>
      </div>
    </header>
  );
}
