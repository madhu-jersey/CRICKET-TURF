import Link from "next/link";
import { SettingsSectionPage } from "../section";

export const metadata = { title: "Advanced" };

export default function AdvancedSettingsPage() {
  return (
    <SettingsSectionPage section="advanced" title="Advanced" sub="The defaults work for most venues. Change these only if you need to.">
      <div className="mb-4 flex max-w-2xl flex-wrap gap-2">
        <Link href="/admin/messages" className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-bold">Message history</Link>
        <Link href="/admin/audit" className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-bold">Activity log</Link>
      </div>
    </SettingsSectionPage>
  );
}
