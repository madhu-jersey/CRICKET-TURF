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
      className={cn("tap grid size-11 shrink-0 place-items-center rounded-full bg-surface text-[15px] font-semibold text-brand shadow-[0_4px_16px_rgb(16_32_58/0.08)] transition hover:bg-surface-low", className)}
    >
      {lang === "te" ? "EN" : "తె"}
    </button>
  );
}
