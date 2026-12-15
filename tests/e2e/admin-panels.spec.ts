/**
 * Admin pages used at the ground — schedule, walk-in, bookings list, settings — on BOTH the desktop and
 * the mobile (Pixel 7) projects. On mobile each page is also checked for sideways scrolling and for tap
 * targets smaller than 44×44 px (the common minimum for a finger).
 */
import { test, expect, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { istDate } from "./helpers";

test.describe.configure({ mode: "serial" });

const TAP_MIN = 44;
let ctx: BrowserContext;
let page: Page;

/** One owner login per project: admin login is rate limited (5 per account per 15 min). */
async function loginOnce(browser: Browser, info: TestInfo) {
  const u = info.project.use;
  ctx = await browser.newContext({
    baseURL: u.baseURL,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
  });
  page = await ctx.newPage();
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("owner@demo.com");
  await page.getByLabel("Password").fill("Demo@1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  const code = (await page.getByTestId("admin-dev-code").locator("strong").textContent())!.trim();
  await page.getByLabel("Login code").fill(code);
  await page.getByRole("button", { name: "Verify code" }).click();
  // First two-step login on this server shows the recovery codes once.
  const overview = page.getByRole("heading", { name: "Today", exact: true });
  const codes = page.getByTestId("recovery-codes");
  await expect(overview.or(codes)).toBeVisible();
  if (await codes.isVisible()) {
    await page.getByTestId("recovery-saved").check();
    await page.getByTestId("recovery-continue").click();
  }
  await expect(overview).toBeVisible();
}

/** Sideways scrolling and too-small tap targets on the current page (mobile only). */
async function layoutProblems(p: Page) {
  return p.evaluate((min) => {
    const out: string[] = [];
    const vw = window.innerWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth}px wide, screen ${vw}px)`);
    const sel = "main button, main a[href], main input:not([type=hidden]), main select, main textarea, [role=dialog] button, [role=dialog] a[href], [role=dialog] input, [role=dialog] select, nav[aria-label='Quick navigation'] a, nav[aria-label='Quick navigation'] button";
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") continue;
      // Links inside a sentence are exempt (WCAG 2.5.8 inline exception).
      if (el.tagName === "A" && st.display === "inline") continue;
      // A checkbox/radio counts as its whole label when the label is the tap target.
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        const lr = el.closest("label")?.getBoundingClientRect();
        if (lr && lr.height >= min) continue;
      }
      // Cells of a horizontally scrolling grid (the schedule) are checked for height only.
      const inScroller = !!el.closest("[data-scroll-grid]");
      if (r.height < min - 0.5 || (!inScroller && r.width < min - 0.5)) {
        const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.id || "").replace(/\s+/g, " ").trim().slice(0, 40);
        out.push(`${el.tagName.toLowerCase()} "${name}" is ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    }
    return [...new Set(out)];
  }, TAP_MIN);
}

async function checkLayout(info: TestInfo, where: string) {
  if (info.project.name !== "mobile") return;
  const problems = await layoutProblems(page);
  expect(problems, `${where} on mobile`).toEqual([]);
}

test.beforeAll(async ({ browser }, info) => {
  await loginOnce(browser, info);
});
test.afterAll(async () => {
  await ctx?.close();
});

test("schedule: day view loads, moves between days, and opens a booking", async ({}, info) => {
  await page.goto("/admin/schedule");
  await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
  await checkLayout(info, "schedule");
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page).toHaveURL(/date=/);
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${istDate(0)}`));
  // Seed data has bookings today/tomorrow; open the first one we can find in the next few days.
  for (let i = 0; i < 4; i++) {
    const block = page.locator("[data-booking-id]").first();
    if (await block.count()) {
      await block.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await checkLayout(info, "schedule booking drawer");
      await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
      return;
    }
    const url = page.url();
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page).not.toHaveURL(url);
  }
  throw new Error("no booking found on the schedule in the next 4 days");
});

test("walk-in: create a booking from the phone", async ({}, info) => {
  await page.goto("/admin/walk-in");
  await page.getByLabel("Date", { exact: true }).fill(istDate(info.project.name === "mobile" ? 4 : 3));
  await checkLayout(info, "walk-in");
  await page.locator('button[aria-pressed="false"]:not([disabled])[data-time]').first().click();
  await page.getByLabel("Customer name").fill(`Walk In ${info.project.name}`);
  await page.getByLabel("Mobile (10 digits)").fill(info.project.name === "mobile" ? "9123456771" : "9123456772");
  await page.getByLabel("Amount received (₹)").fill("500");
  await page.getByTestId("walkin-submit").click();
  await expect(page.getByText(/Booked BBA-/)).toBeVisible();
  await checkLayout(info, "walk-in after booking");
});

test("SEC-67 walk-in: a slow grid answer for the first date can't replace the grid of the date picked meanwhile", async ({}, info) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let seen!: () => void;
  const requested = new Promise<void>((r) => (seen = r));
  let held = false;
  await page.route("**/api/admin/availability?*", async (route) => {
    if (!held) {
      held = true;
      seen();
      await gate; // hold the very first grid answer (today)
    }
    await route.continue().catch(() => {}); // may have been aborted by the newer request
  });
  try {
    await page.goto("/admin/walk-in");
    await requested;
    const st = page.getByTestId("walkin-grid-state");
    await page.getByLabel("Date", { exact: true }).fill(istDate(info.project.name === "mobile" ? 6 : 5));
    const chosen = (await st.getAttribute("data-selection"))!;
    await expect(st).toHaveAttribute("data-grid-for", chosen);
    release();
    await page.waitForLoadState("networkidle");
    await expect(st).toHaveAttribute("data-selection", chosen);
    await expect(st).toHaveAttribute("data-grid-for", chosen);
  } finally {
    release();
    await page.unroute("**/api/admin/availability?*");
  }
});

test("SEC-67 schedule: quick day changes always show the day in the address", async () => {
  await page.goto("/admin/schedule");
  const dateBox = page.locator('main input[type="date"][aria-label="Date"]');
  const next = page.getByRole("button", { name: "Next day" });
  await next.click();
  await next.click();
  await next.click();
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    const inUrl = new URL(page.url()).searchParams.get("date");
    expect(inUrl).toBeTruthy();
    expect(await dateBox.inputValue()).toBe(inUrl);
  }).toPass({ timeout: 15_000 });
});

test("today: a new booking shows up with its balance, and collecting it marks it paid", async ({}, info) => {
  const day = istDate(info.project.name === "mobile" ? 9 : 8);
  const who = `Today Board ${info.project.name}`;
  await page.goto(`/admin/walk-in?date=${day}`);
  await page.locator('button[aria-pressed="false"]:not([disabled])[data-time]').first().click();
  await page.getByLabel("Customer name").fill(who);
  await page.getByLabel("Mobile (10 digits)").fill(info.project.name === "mobile" ? "9123456773" : "9123456774");
  await page.getByLabel("Amount received (₹)").fill("0");
  await page.getByTestId("walkin-submit").click();
  await expect(page.getByText(/Booked BBA-/)).toBeVisible();

  await page.goto(`/admin?date=${day}`);
  await checkLayout(info, "today");
  const row = page.getByTestId("today-row").filter({ hasText: who });
  await expect(row).toContainText("to collect");
  await row.getByRole("button", { name: /^Collect/ }).click();
  await row.getByRole("button", { name: "Cash" }).click();
  await expect(row).toContainText("Paid");
  await expect(page.getByText(/received/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("today-row").filter({ hasText: who })).toContainText("Paid");
});

test("bookings list: search finds the walk-in and the drawer opens", async ({}, info) => {
  await page.goto("/admin/bookings");
  await checkLayout(info, "bookings list");
  await page.getByLabel("Search").fill(`Walk In ${info.project.name}`);
  await page.getByLabel("Search").press("Enter");
  await expect(page).toHaveURL(/q=/);
  const row = info.project.name === "mobile" ? page.locator("ul li button").filter({ hasText: `Walk In ${info.project.name}` }).first() : page.getByRole("button", { name: "Manage" }).first();
  await row.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#drawer-title")).toHaveText(/BBA-/);
  await checkLayout(info, "booking drawer");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("settings: change a value, save, and it sticks after reload", async ({}, info) => {
  await page.goto("/admin/settings");
  await checkLayout(info, "settings");
  await page.getByRole("link", { name: /Advanced/ }).click();
  await expect(page.getByRole("heading", { name: "Advanced" })).toBeVisible();
  await checkLayout(info, "advanced settings");
  const field = page.locator("#s-maxDaysAhead");
  const before = await field.inputValue();
  const next = before === "21" ? "20" : "21";
  await field.fill(next);
  await page.getByTestId("save-settings").click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("#s-maxDaysAhead")).toHaveValue(next);
  // Put it back so other tests see the seeded value.
  await page.locator("#s-maxDaysAhead").fill(before);
  await page.getByTestId("save-settings").click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
});

// Owner pages used less often at the ground, but still on a phone. One test with soft checks so a
// run reports every page's problems at once. [SEC-63]
test("owner pages (today, money, settings and every settings page) load and pass the phone layout check", async ({}, info) => {
  for (const [path, heading] of [
    ["/admin", "Today"],
    ["/admin/money", "Money"],
    ["/admin/settings", "Settings"],
    ["/admin/pricing", "Prices"],
    ["/admin/settings/pass", "Monthly pass"],
    ["/admin/courts", "Opening hours"],
    ["/admin/blocked", "Closed days and times"],
    ["/admin/settings/business", "Business details"],
    ["/admin/gallery", "Photos"],
    ["/admin/team", "Staff logins"],
    ["/admin/customers", "Customers"],
    ["/admin/settings/advanced", "Advanced"],
    ["/admin/audit", "Activity log"],
    ["/admin/messages", "Message history"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
    if (info.project.name === "mobile") expect.soft(await layoutProblems(page), `${heading} on mobile`).toEqual([]);
  }
});
