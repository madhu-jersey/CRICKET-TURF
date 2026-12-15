import { requireAdminPage } from "@/lib/auth/admin";
import { getSettings } from "@/lib/booking/data";
import { PageHeader } from "@/components/admin/shell";
import { SettingsForm, type SettingsSection } from "@/components/admin/settings-form";
import { SETTINGS_FIELDS } from "@/lib/admin/settings-fields";
import { otpCapUsage } from "@/lib/otp-service";
import { env } from "@/lib/env";

/** One part of the settings form. Every part saves the whole settings row, so nothing else changes. */
export async function SettingsSectionPage({ section, title, sub, children }: { section: SettingsSection; title: string; sub: string; children?: React.ReactNode }) {
  await requireAdminPage("OWNER");
  const [s, otpToday] = await Promise.all([getSettings(), otpCapUsage()]);
  const initial = Object.fromEntries(
    SETTINGS_FIELDS.map((k) => {
      const v = s[k as keyof typeof s];
      if (k === "ownerAlertPhone" || k === "phone") return [k, String(v ?? "").replace(/^\+91/, "")];
      return [k, String(v ?? "")];
    }),
  ) as Record<(typeof SETTINGS_FIELDS)[number], string>;
  return (
    <>
      <PageHeader title={title} sub={sub} back={{ href: "/admin/settings", label: "Settings" }} />
      {children}
      <SettingsForm section={section} initial={initial} otpToday={otpToday} providers={{ payment: env.paymentProvider, messaging: env.messagingProvider, otp: env.otpProvider, demo: env.demoMode }} />
    </>
  );
}
