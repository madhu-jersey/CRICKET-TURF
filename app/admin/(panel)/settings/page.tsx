import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/admin";
import { PageHeader } from "@/components/admin/shell";
import { ArrowRightIcon } from "@/components/ui/icons";

export const metadata = { title: "Settings" };

const GROUPS: { title: string; items: { href: string; label: string; text: string }[] }[] = [
  {
    title: "Bookings and prices",
    items: [
      { href: "/admin/pricing", label: "Prices", text: "Hourly prices for each court" },
      { href: "/admin/settings/pass", label: "Monthly pass", text: "Day and night pass prices, and the online advance" },
      { href: "/admin/courts", label: "Opening hours", text: "When each court opens and closes" },
      { href: "/admin/blocked", label: "Closed days and times", text: "Close a court for rain, repairs or an event" },
    ],
  },
  {
    title: "Your business",
    items: [
      { href: "/admin/settings/business", label: "Business details", text: "Name, address, map link, phone and your booking alerts" },
      { href: "/admin/gallery", label: "Photos", text: "The pictures on the website" },
      { href: "/admin/team", label: "Staff logins", text: "Who can sign in to this dashboard" },
      { href: "/admin/customers", label: "Customers", text: "Everyone who has booked, and blocked numbers" },
    ],
  },
  {
    title: "Rarely needed",
    items: [{ href: "/admin/settings/advanced", label: "Advanced", text: "Booking rules, refunds, limits, message history and activity log" }],
  },
];

export default async function SettingsPage() {
  await requireAdminPage("OWNER");
  return (
    <>
      <PageHeader title="Settings" />
      <div className="max-w-2xl space-y-6">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 px-1 text-sm font-bold text-muted">{g.title}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {g.items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-low">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold">{i.label}</span>
                      <span className="block text-sm text-muted">{i.text}</span>
                    </span>
                    <ArrowRightIcon className="size-5 shrink-0 text-haze" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
