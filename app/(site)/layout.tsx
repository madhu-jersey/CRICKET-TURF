import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { DemoBanner, HideOnFlow, MobileBookBar } from "@/components/site/misc";
import { SiteProvider } from "@/components/site/site-context";
import { env } from "@/lib/env";
import { getT } from "@/lib/lang-server";
import { getSettings } from "@/lib/booking/data";
import { siteConfig } from "@/config/site";

// Every public page reads live settings/availability, so nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, { lang }] = await Promise.all([getSettings().catch(() => null), getT()]);
  const phone = settings?.phone ?? siteConfig.phoneE164;
  return (
    <SiteProvider lang={lang} phone={phone}>
    <div lang={lang === "te" ? "te" : undefined} className="flex min-h-dvh flex-col bg-surface text-ink">
      <a href="#main" className="sr-only z-50 rounded-xl bg-flood px-4 py-2 font-bold text-flood-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      {env.demoMode && <DemoBanner />}
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <HideOnFlow>
        <SiteFooter address={settings?.address ?? siteConfig.streetAddress} phone={phone} />
      </HideOnFlow>
      <MobileBookBar />
    </div>
    </SiteProvider>
  );
}
