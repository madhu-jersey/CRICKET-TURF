/**
 * The one Supabase host gallery images may come from: the host of SUPABASE_URL, or none when it isn't
 * set. Never "*.supabase.co": anyone can create a Supabase project, so a wildcard would let injected
 * markup send data out through image URLs (CSP) and let strangers use our image optimiser. [SEC-68]
 * Used by proxy.ts (CSP) and next.config.ts (images.remotePatterns, read at build time).
 */
export function supabaseImageHost(url = process.env.SUPABASE_URL): string | null {
  try {
    const u = new URL((url ?? "").trim());
    return u.protocol === "https:" && /^[a-z0-9.-]+$/.test(u.hostname) ? u.hostname : null;
  } catch {
    return null;
  }
}
