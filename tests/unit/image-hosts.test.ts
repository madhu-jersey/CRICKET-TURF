/** SEC-68: images may come from our own Supabase project only, never from any *.supabase.co. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { supabaseImageHost } from "@/lib/image-hosts";
import { buildCsp } from "@/proxy";

const imgSrc = () => buildCsp("n", false).split("; ").find((d) => d.startsWith("img-src"))!;
afterEach(() => vi.unstubAllEnvs());

describe("SEC-68 image hosts", () => {
  it("takes the exact https host of SUPABASE_URL, and nothing otherwise", () => {
    expect(supabaseImageHost("https://our-project.supabase.co/")).toBe("our-project.supabase.co");
    for (const bad of ["", "not a url", "http://our-project.supabase.co", "https://*.supabase.co"]) expect(supabaseImageHost(bad), bad).toBeNull();
  });
  it("the CSP lists only that host, with no wildcard", () => {
    vi.stubEnv("SUPABASE_URL", "https://our-project.supabase.co");
    expect(imgSrc()).toContain("https://our-project.supabase.co");
    expect(buildCsp("n", false)).not.toContain("*");
  });
  it("no Supabase host at all when SUPABASE_URL is empty", () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect(imgSrc()).not.toContain("supabase");
  });
});
