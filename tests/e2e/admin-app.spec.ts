import { test, expect } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "Checks files, once");

// The staff dashboard can be installed as an app (home screen / desktop).
test("admin app: manifest, icons and service worker are served, and the login page links them", async ({ page, request }) => {
  const m = await request.get("/admin.webmanifest");
  expect(m.ok()).toBe(true);
  const manifest = await m.json();
  expect(manifest).toMatchObject({ start_url: "/admin", scope: "/admin", display: "standalone" });
  for (const icon of manifest.icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  const sw = await request.get("/admin/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["content-type"]).toContain("javascript");
  // It must never store pages or data: no Cache Storage use at all.
  expect(await sw.text()).not.toMatch(/caches\./);

  await page.goto("/admin/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/admin.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/app/apple-touch-icon.png");
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration("/admin"))?.scope ?? "")).toMatch(/\/admin$/);
});
