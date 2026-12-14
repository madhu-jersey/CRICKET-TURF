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
    <Link href="/" className={cn("flex min-h-11 min-w-0 items-center gap-2.5", className)} aria-label={`${siteConfig.name} home`}>
      <span className="min-w-0">
        <span className="block text-[13px] leading-snug text-muted">{siteConfig.city}</span>
        <span className="font-display block truncate text-lg font-bold leading-tight text-ink sm:text-xl">{siteConfig.name}</span>
      </span>
    </Link>
  );
}

/** Plain bar with a back arrow, a title and the language switch; used on every task screen. */
export function TaskHeader({ title, onBack, backLabel, children }: { title: string; onBack?: () => void; backLabel?: string; children?: React.ReactNode }) {
  const t = useT();
  const back = "tap -ml-2.5 grid size-11 shrink-0 place-items-center rounded-lg text-ink transition hover:bg-surface-mid";
  return (
    <header className="sticky top-0 z-40 bg-page">
      <div className="mx-auto max-w-2xl px-[18px] pt-2">
        <div className="flex items-center gap-1">
          {onBack ? (
            <button type="button" onClick={onBack} className={back} aria-label={backLabel ?? t("Back")}>
              <ArrowLeftIcon className="size-5" />
            </button>
          ) : (
            <Link href="/" className={back} aria-label={`${siteConfig.name} home`}>
              <ArrowLeftIcon className="size-5" />
            </Link>
          )}
          <h1 className="font-display mr-auto text-lg font-semibold leading-tight">{title}</h1>
          <LangToggle />
        </div>
        {children}
      </div>
    </header>
  );
}

const TASK_TITLES: Record<string, string> = { "/my-bookings": "My bookings", "/pass": "Monthly pass" };

export function SiteHeader() {
  const pathname = usePathname();
  const t = useT();
  if (pathname === "/book") return null; // the booking form draws its own header with the 3 steps
  if (TASK_TITLES[pathname]) return <TaskHeader title={t(TASK_TITLES[pathname])} />;
  const link = "tap flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-medium text-ink transition hover:bg-surface-mid";
  return (
    <header className="sticky top-0 z-40 bg-page">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-[18px] md:px-8 md:h-[4.5rem]">
        <Logo />
        <nav aria-label="Main" className="flex shrink-0 items-center gap-1">
          <Link href="/#pricing" className={cn(link, "max-md:hidden")}>{t("Pricing")}</Link>
          <Link href="/gallery" className={cn(link, "max-md:hidden")}>{t("Gallery")}</Link>
          <Link href="/my-bookings" className={cn(link, "max-sm:px-2.5")} aria-label={t("My bookings")}>
            <TicketIcon className="size-[22px] sm:hidden" />
            <span className="max-sm:hidden">{t("My bookings")}</span>
          </Link>
          <LangToggle />
          <Link href="/book" className={buttonClass("primary", "sm", "ml-3 px-5 max-md:hidden md:min-h-11")}>{t("Book a slot")}</Link>
        </nav>
      </div>
    </header>
  );
}
