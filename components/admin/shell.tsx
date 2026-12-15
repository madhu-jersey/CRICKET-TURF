"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminApi } from "@/lib/admin/client";
import { cn } from "@/lib/utils";
import { ArrowLeftIcon, UserIcon } from "@/components/ui/icons";
import { InstallApp } from "@/components/admin/install-app";

type IconProps = React.SVGProps<SVGSVGElement>;
const svg = (p: IconProps, d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>{d}</svg>
);
const TodayIcon = (p: IconProps) => svg(p, <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17M8.5 14.5h3" /></>);
const PlusIcon = (p: IconProps) => svg(p, <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>);
const SearchIcon = (p: IconProps) => svg(p, <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>);
const MoneyIcon = (p: IconProps) => svg(p, <><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6.5 9.5v5M17.5 9.5v5" /></>);
const GearIcon = (p: IconProps) => svg(p, <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></>);

/** The whole menu: three screens for staff, five for the owner. Everything else lives inside Settings. */
const NAV = [
  { href: "/admin", label: "Today", Icon: TodayIcon, match: ["/admin/schedule"] },
  { href: "/admin/walk-in", label: "New booking", short: "New", Icon: PlusIcon },
  { href: "/admin/bookings", label: "Find", Icon: SearchIcon },
  { href: "/admin/money", label: "Money", Icon: MoneyIcon, owner: true },
  {
    href: "/admin/settings",
    label: "Settings",
    Icon: GearIcon,
    owner: true,
    match: ["/admin/pricing", "/admin/courts", "/admin/blocked", "/admin/gallery", "/admin/team", "/admin/customers", "/admin/messages", "/admin/audit"],
  },
] as const;

export function AdminShell({ children, name, email, role }: { children: React.ReactNode; name: string; email: string; role: "OWNER" | "STAFF" }) {
  const pathname = usePathname();
  const items = NAV.filter((n) => !("owner" in n) || role === "OWNER");
  const active = (n: (typeof NAV)[number]) =>
    n.href === "/admin" ? pathname === "/admin" || pathname.startsWith("/admin/schedule") : pathname.startsWith(n.href) || ("match" in n && n.match.some((m) => pathname.startsWith(m)));

  const logout = async () => {
    await adminApi("/api/admin/login", { method: "DELETE" }).catch(() => {});
    window.location.href = "/admin/login";
  };

  return (
    <div className="min-h-dvh bg-page text-ink lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-4 py-6 lg:flex">
        <Link href="/admin" className="mb-8 block px-3">
          <span className="block text-[13px] text-muted">{role === "OWNER" ? "Owner" : "Staff"}</span>
          <span className="block font-display text-lg font-bold leading-tight">Boundary Box Arena</span>
        </Link>
        <nav aria-label="Admin" className="flex flex-col gap-1">
          {items.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-semibold transition-colors",
                active(n) ? "bg-brand text-white" : "text-muted hover:bg-surface-low hover:text-ink",
              )}
            >
              <n.Icon className="size-5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <InstallApp className="mb-3 mt-auto" />
        <div className="mt-auto rounded-2xl bg-surface-low p-3 text-sm">
          <p className="truncate font-semibold">{name}</p>
          <p className="truncate text-xs text-muted">{email}</p>
          <div className="mt-2 flex gap-4 text-sm font-semibold">
            <Link href="/admin/account" className="text-brand hover:underline">My account</Link>
            <button onClick={logout} className="text-muted hover:text-ink hover:underline">Sign out</button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <Link href="/admin" className="min-w-0">
          <span className="block truncate font-display text-[17px] font-bold leading-tight">Boundary Box Arena</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
        <InstallApp />
        <Link href="/admin/account" aria-label="My account" className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface-low px-3 text-xs font-bold text-muted">
          <UserIcon className="size-4" />
          {role === "OWNER" ? "Owner" : "Staff"}
        </Link>
        </div>
      </header>

      <main id="admin-main" className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>

      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
      >
        {items.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n) ? "page" : undefined}
            className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-bold", active(n) ? "text-brand" : "text-muted")}
          >
            <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active(n) && "bg-surface-high")}>
              <n.Icon className="size-[22px]" />
            </span>
            {"short" in n ? n.short : n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, children, back, sub }: { title: string; children?: React.ReactNode; back?: { href: string; label: string }; sub?: React.ReactNode }) {
  return (
    <div className="mb-5">
      {back && (
        <Link href={back.href} className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-brand md:min-h-0 md:py-1">
          <ArrowLeftIcon className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-bold leading-tight sm:text-3xl">{title}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
      {sub && <p className="mt-1 text-[15px] text-muted">{sub}</p>}
    </div>
  );
}

export function Card({ children, className, title }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-4 sm:p-5", className)}>
      {title && <h2 className="mb-3 text-[15px] font-bold">{title}</h2>}
      {children}
    </section>
  );
}

const STATUS: Record<string, [string, string]> = {
  PENDING_PAYMENT: ["Waiting for payment", "bg-warn-soft text-warn-ink"],
  CONFIRMED: ["Confirmed", "bg-mint text-mint-ink"],
  COMPLETED: ["Played", "bg-surface-high text-ink"],
  EXPIRED: ["Expired", "bg-surface-low text-muted"],
  CANCELLED: ["Cancelled", "bg-danger-soft text-danger-ink"],
  REFUNDED: ["Refunded", "bg-surface-mid text-coal-2"],
  NO_SHOW: ["No-show", "bg-warn-soft text-warn-ink"],
  MOCKED: ["Demo", "bg-surface-mid text-muted"],
  SENT: ["Sent", "bg-mint text-mint-ink"],
  QUEUED: ["Waiting", "bg-warn-soft text-warn-ink"],
  FAILED: ["Failed", "bg-danger-soft text-danger-ink"],
};

export function statusLabel(status: string) {
  return STATUS[status]?.[0] ?? status.replace("_", " ").toLowerCase();
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold", STATUS[status]?.[1] ?? "bg-surface-low")}>{statusLabel(status)}</span>;
}

/** Grey placeholder blocks shown while a page loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-surface-high/70", className)} />;
}
