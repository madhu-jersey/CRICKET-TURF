export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-[18px] pb-24 pt-5 md:pt-12">
      <h1 className="font-display text-3xl font-bold leading-tight text-balance md:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-haze">Last updated {updated}</p>
      <div className="mt-8 space-y-4 leading-relaxed text-muted [&_a:not([class])]:font-medium [&_a:not([class])]:text-ink [&_a:not([class])]:underline [&_a:not([class])]:underline-offset-4 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
        {children}
      </div>
    </div>
  );
}
