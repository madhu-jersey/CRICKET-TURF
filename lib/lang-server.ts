import "server-only";
import { cookies } from "next/headers";
import { asLang, LANG_COOKIE, translate, type T } from "@/lib/i18n";

/** The visitor's language (cookie set by the EN / తెలుగు switch) and a translate function for server pages. */
export async function getT() {
  const lang = asLang((await cookies()).get(LANG_COOKIE)?.value);
  const t: T = (k, v) => translate(lang, k, v);
  return { lang, t };
}
