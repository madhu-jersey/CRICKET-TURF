import { expect, type Page, type TestInfo } from "@playwright/test";

let phoneCounter = 0;
/** Distinct, valid Indian mobile per test/project so OTP rate limits never collide. */
export function testPhone(info: TestInfo) {
  phoneCounter++;
  const project = info.project.name === "mobile" ? 7 : 8;
  return `9${project}${String(info.workerIndex).padStart(2, "0")}${String(Date.now() % 100000).padStart(5, "0")}${phoneCounter % 10}`.slice(0, 10);
}

/** IST date key `days` from now. */
export function istDate(days: number) {
  const t = new Date(Date.now() + 330 * 60_000 + days * 86_400_000);
  return t.toISOString().slice(0, 10);
}

/** Step 1: picks the day and the first free time (`hours` back-to-back), then continues to the details. */
export async function pickSlot(page: Page, opts: { dateIndex: number; sport?: "cricket" | "pickleball"; hours?: number }) {
  const hours = opts.hours ?? 1;
  await page.goto(`/book?sport=${opts.sport ?? "cricket"}`);
  await page.waitForLoadState("networkidle"); // hydrated; a click before that is lost
  await page.locator('section[aria-labelledby="h-date"] button').nth(opts.dateIndex).click();
  await expect(page.locator('button[data-fits="true"]').first()).toBeVisible();
  // Pin the slots by time: "the first free slot" can be a different button once one is selected.
  const states = await page.locator("button[data-time]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-time")!, e.getAttribute("data-fits") === "true"] as const));
  const at = states.findIndex((_, i) => states.slice(i, i + hours).length === hours && states.slice(i, i + hours).every((x) => x[1]));
  const times = states.slice(at, at + hours).map((x) => x[0]);
  for (const time of times) {
    const slot = page.locator(`button[data-time="${time}"]`);
    await slot.click();
    await expect(slot).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByTestId("next-action").click();
  return times[0];
}

/** Step 2: proves the number with the demo code. */
export async function verifyPhone(page: Page, phone: string) {
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByTestId("verify-phone").click();
  const code = (await page.getByTestId("dev-otp-code").textContent())!.trim();
  await page.getByLabel("Digit 1").fill(code); // paste-style fill of all 6 digits
  await expect(page.getByTestId("phone-verified")).toBeVisible();
}

/** Goes through the 3 booking steps up to the open payment window. Returns the booking code and slot time. */
export async function bookThroughReview(page: Page, info: TestInfo, opts: { dateIndex: number; sport?: "cricket" | "pickleball"; expectOffer?: boolean; hours?: number }) {
  const time = await pickSlot(page, opts);
  await page.getByLabel("Your name").fill("E2E Player");
  await verifyPhone(page, testPhone(info));
  if (opts.expectOffer !== false) {
    await expect(page.getByTestId("offer-applied")).toBeVisible();
    await expect(page.getByTestId("discount-line")).toBeVisible();
  }
  await page.getByTestId("terms").check();
  await page.getByTestId("hold-button").click();
  await expect(page.getByTestId("hold-timer")).toBeVisible();
  const code = (await page.getByTestId("hold-code").textContent())!.trim();
  await page.getByTestId("pay-button").click();
  await expect(page.getByTestId("mock-success")).toBeVisible();
  return { code, time };
}
