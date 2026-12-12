/**
 * SEC-67: late availability answers must never replace the grid for a newer selection.
 * Each test holds back a specific /api/availability response on purpose so it arrives late, then
 * checks the grid shown is for the court + date selected now (data-grid-for === data-selection).
 * Runs on desktop and mobile. No fixed sleeps: tests wait for responses and DOM state.
 */
import { test, expect, type Page, type Route } from "@playwright/test";

/** Holds the first availability request matching `match` until `release()` is called. */
async function holdFirst(page: Page, match: (url: URL) => boolean) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held = false;
  let seen!: () => void;
  const requested = new Promise<void>((r) => (seen = r));
  await page.route("**/api/availability?*", async (route: Route) => {
    const url = new URL(route.request().url());
    if (!held && match(url)) {
      held = true;
      seen();
      await gate;
    }
    await route.continue().catch(() => {}); // the browser may have aborted it meanwhile
  });
  return { release: () => release(), requested };
}

const state = (page: Page) => page.getByTestId("slot-grid-state");
async function expectGridMatchesSelection(page: Page) {
  await expect(state(page)).not.toHaveAttribute("data-grid-for", "");
  const sel = await state(page).getAttribute("data-selection");
  await expect(state(page)).toHaveAttribute("data-grid-for", sel!);
}
const noStaleNotice = async (page: Page) => {
  await expect(page.getByText(/someone just booked|no longer free/i)).toHaveCount(0);
};

test("SEC-67 a slow first load for today can't replace the grid of the date picked meanwhile", async ({ page }) => {
  const h = await holdFirst(page, () => true); // the very first grid request (today)
  await page.goto("/book?sport=cricket");
  await h.requested;
  await page.locator('section[aria-labelledby="h-date"] button').nth(4).click();
  await expectGridMatchesSelection(page); // the chosen date's grid is shown…
  const chosen = await state(page).getAttribute("data-selection");
  h.release(); // …then today's late answer arrives (or was aborted)
  await page.waitForLoadState("networkidle");
  await expect(state(page)).toHaveAttribute("data-grid-for", chosen!);
  await expect(state(page)).toHaveAttribute("data-selection", chosen!);
  await noStaleNotice(page);
});

test("SEC-67 switching court mid-load shows the new court's grid", async ({ page }) => {
  const h = await holdFirst(page, () => true); // Pickleball Court 1, today
  await page.goto("/book?sport=pickleball");
  await h.requested;
  await page.getByRole("button", { name: "Pickleball Court 2" }).click();
  await expectGridMatchesSelection(page);
  const chosen = await state(page).getAttribute("data-selection");
  h.release();
  await page.waitForLoadState("networkidle");
  await expect(state(page)).toHaveAttribute("data-grid-for", chosen!);
  await noStaleNotice(page);
});

test("SEC-67 a 30-second refresh answer that arrives after a date change is ignored", async ({ page }) => {
  await page.clock.install();
  await page.goto("/book?sport=cricket");
  await expectGridMatchesSelection(page); // today's first load done
  const today = await state(page).getAttribute("data-selection");
  const h = await holdFirst(page, (u) => `${u.searchParams.get("courtId")}|${u.searchParams.get("date")}` === today);
  await page.clock.runFor(30_000); // fires the refresh for today; we hold its answer
  await h.requested;
  await page.locator('section[aria-labelledby="h-date"] button').nth(3).click();
  await expectGridMatchesSelection(page);
  const chosen = await state(page).getAttribute("data-selection");
  expect(chosen).not.toBe(today);
  h.release();
  await page.waitForLoadState("networkidle");
  await expect(state(page)).toHaveAttribute("data-grid-for", chosen!);
  await noStaleNotice(page);
});

test("SEC-67 an aborted load never leaves the grid stuck on loading", async ({ page }) => {
  await page.clock.install();
  const h = await holdFirst(page, () => true); // first load for today hangs…
  await page.goto("/book?sport=cricket");
  await h.requested;
  await page.clock.runFor(30_000); // …the refresh replaces (aborts) it and must still fill the grid
  await expectGridMatchesSelection(page);
  h.release();
  await page.waitForLoadState("networkidle");
  await expectGridMatchesSelection(page);
  // A real grid is drawn: slot buttons, or the "no free time" message late in the day — never the skeleton.
  await expect(page.locator("button[data-time]").or(page.getByText("No free time on this day.")).first()).toBeVisible();
  await expect(page.locator('section[aria-labelledby="h-time"] .animate-pulse, .animate-pulse.h-\\[68px\\]')).toHaveCount(0);
});
