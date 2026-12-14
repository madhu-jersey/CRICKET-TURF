"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { buttonClass } from "@/components/ui/button";
import { ArrowRightIcon, ChatIcon } from "@/components/ui/icons";
import { useSite, useT, whatsappLink } from "@/components/site/site-context";
import { cn } from "@/lib/utils";

export function DemoBanner() {
  return (
    <div className="bg-flood px-4 py-1.5 text-center text-[13px] font-bold text-flood-ink">
      Demo: payments and messages are simulated — no real money is charged.
    </div>
  );
}

const FLOW = ["/book", "/pass"];
/** Hides the site footer on the booking and pass screens, which have their own bottom bar. */
export function HideOnFlow({ children }: { children: React.ReactNode }) {
  return FLOW.includes(usePathname()) ? null : children;
}

/** Sticky thumb-zone bar on mobile: WhatsApp + Book now. Hidden where the page has its own main action. */
export function MobileBookBar() {
  const pathname = usePathname();
  const t = useT();
  const { phone } = useSite();
  if (FLOW.includes(pathname) || pathname.startsWith("/booking") || pathname === "/my-bookings") return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 shadow-[0_-4px_16px_rgb(15_61_46/0.1)] md:hidden">
      <div className="flex gap-3">
        <a href={whatsappLink(phone, "Hi, I'd like to book a slot.")} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="tap grid size-12 shrink-0 place-items-center rounded-xl bg-turf text-white">
          <ChatIcon className="size-6" />
        </a>
        <Link href="/book" className={buttonClass("flood", "md", "flex-1")}>
          {t("Book now")} <ArrowRightIcon className="size-5" />
        </Link>
      </div>
    </div>
  );
}

/** Fades children in when scrolled into view (disabled by prefers-reduced-motion in CSS). */
export function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: React.ReactNode; className?: string; delay?: number; as?: "div" | "section" | "li" }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.classList.add("is-visible");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as never} className={cn("reveal", className)} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  );
}
