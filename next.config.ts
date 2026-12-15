import type { NextConfig } from "next";
import { supabaseImageHost } from "./lib/image-hosts";

const imageHost = supabaseImageHost();

const nextConfig: NextConfig = {
  turbopack: { root: process.cwd() },
  // Lets the e2e suite build into its own folder while a dev server is running.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "bcryptjs"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      // Gallery uploads with STORAGE_PROVIDER=supabase (public bucket URLs): our project only. [SEC-68]
      ...(imageHost ? [{ protocol: "https" as const, hostname: imageHost, pathname: "/storage/v1/object/public/**" }] : []),
    ],
    formats: ["image/avif", "image/webp"],
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Security headers on every response (the per-page CSP with a nonce is added in proxy.ts). [SEC-21]
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), usb=(), interest-cohort=(), payment=(self \"https://api.razorpay.com\")" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
      // Nothing here is meant to be loaded by other sites (crawlers fetch server-side, which CORP
      // doesn't affect). [SEC-65]
      { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
    ];
    return [
      { source: "/(.*)", headers: common },
      { source: "/api/((?!files/).*)", headers: [{ key: "Cache-Control", value: "no-store" }] },
      // API responses are JSON, but an unknown /api path renders an HTML 404 that proxy.ts (pages
      // only) gives no CSP. Lock those down; /api/files sets its own image CSP. [SEC-65]
      { source: "/api", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }] },
      { source: "/api/((?!files/).*)", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }] },
      { source: "/admin/(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }] },
      // The installed staff app's service worker lives in /admin/ but also covers the /admin page itself.
      { source: "/admin/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/admin" }] },
    ];
  },
};

export default nextConfig;
