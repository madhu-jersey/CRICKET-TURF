"use client";

import { createContext, useCallback, useContext } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, translate, type Lang, type T } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Language and venue phone for client components on the public site. */
const Ctx = createContext<{ lang: Lang; phone: string }>({ lang: "en", phone: "" });

export function SiteProvider({ lang, phone, children }: { lang: Lang; phone: string; children: React.ReactNode }) {
  return <Ctx.Provider value={{ lang, phone }}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);
export function useT(): T {
  const { lang } = useContext(Ctx);
  return useCallback((k, v) => translate(lang, k, v), [lang]);
}
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export function LangToggle({ className }: { className?: string }) {
  const { lang } = useSite();
  const router = useRouter();
  const other = lang === "te" ? "en" : "te";
  return (
    <button
      type="button"
      aria-label={lang === "te" ? "EN / తెలుగు — switch to English" : "EN / తెలుగు — switch to Telugu"}
      onClick={() => {
        document.cookie = `${LANG_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
      className={cn("tap min-h-11 shrink-0 rounded-xl border border-white/40 px-2.5 text-xs font-semibold text-white transition hover:bg-turf-2", className)}
    >
      <span className={cn(lang === "en" && "text-flood")}>EN</span> / <span className={cn(lang === "te" && "text-flood")}>తెలుగు</span>
    </button>
  );
}
