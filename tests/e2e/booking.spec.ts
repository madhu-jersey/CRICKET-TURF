import { test, expect } from "@playwright/test";
import { bookThroughReview, istDate, pickSlot, testPhone, verifyPhone } from "./helpers";

test("happy path: home → 3-step booking with new-customer offer → OTP → pay → confirmation", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByText("Demo: payments and messages are simulated")).toBeVisible();
  await page.getByRole("link", { name: /^Box Cricket from/ }).first().click();
  await expect(page).toHaveURL(/\/book\?sport=cricket/);

  const { code } = await bookThroughReview(page, info, { dateIndex: 2, hours: 2 });
  await expect(page.getByText(/· 2 hrs/)).toBeVisible();
  await page.getByTestId("mock-success").click();

  await expect(page).toHaveURL(new RegExp(`/booking/${code}`));
  await expect(page.getByRole("heading", { name: "Slot confirmed!" })).toBeVisible();
  await expect(page.getByTestId("booking-status")).toHaveText("Confirmed");
  await expect(page.getByText(/You saved ₹\d+ \(first booking\)/)).toBeVisible();
  await expect(page.getByRole("img", { name: new RegExp(`QR code for booking ${code}`) })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add to Google Calendar" })).toHaveAttribute("href", /calendar\.google\.com/);
});

test("payment failure → retry → success", async ({ page }, info) => {
  const { code } = await bookThroughReview(page, info, { dateIndex: 3, sport: "pickleball" });
  await page.getByTestId("mock-failure").click();
  await expect(page.getByRole("heading", { name: "Payment failed" })).toBeVisible();
  await expect(page.getByText(/your slot is still held/i)).toBeVisible();
  await page.getByTestId("retry-payment").click();
  await page.getByTestId("mock-success").click();
  await expect(page).toHaveURL(new RegExp(`/booking/${code}`));
  await expect(page.getByTestId("booking-status")).toHaveText("Confirmed");
});

test("cancel with refund (more than 2 hours ahead)", async ({ page }, info) => {
  const { code } = await bookThroughReview(page, info, { dateIndex: 9 });
  await page.getByTestId("mock-success").click();
  await expect(page.getByTestId("booking-status")).toHaveText("Confirmed");

  await expect(page.getByText("Balance at venue")).toBeVisible();
  await expect(page.getByText("Cancel now and get ₹300 back.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  // Money back needs a new code, even though this phone was just verified on this device. [SEC-43]
  await expect(page.getByText("To send your refund, confirm it's you with a new code.")).toBeVisible();
  const otp = (await page.getByTestId("dev-otp-code").textContent())!.trim();
  await page.getByLabel("Digit 1").fill(otp);
  await page.getByTestId("confirm-cancel").click();
  // The page refreshes itself after a cancel; the refund message must outlive that, and a reload. [SEC-69]
  await expect(page.getByTestId("refund-sent")).toContainText("Refund of ₹300 sent");
  // …and be readable where the customer is left: fully on screen and below the sticky header.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const msg = document.querySelector('[data-testid="refund-sent"]')!.getBoundingClientRect();
        const header = document.querySelector("header")!.getBoundingClientRect();
        return msg.top >= header.bottom && msg.bottom <= window.innerHeight;
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByTestId("refund-sent")).toContainText("Refund of ₹300 sent");
  await expect(page.getByTestId("booking-status")).toHaveText("Cancelled · refunded");
  await expect(page.getByText("Balance at venue")).toHaveCount(0); // nothing is owed after a cancel
  await expect(page.getByTestId("booking-code")).toHaveText(code);
});

test("slot that is already held shows as booked to others", async ({ page, browser }, info) => {
  // --repeat-each reuses one server database: spread repeats over days so no day fills up
  // (a full day shows "No free time" instead of the grid). A normal run uses day 4.
  const dateIndex = 4 + (info.repeatEachIndex % 8);
  const { code, time } = await bookThroughReview(page, info, { dateIndex });
  expect(code).toMatch(/^BBA-/);
  // A second visitor sees the held slot as Booked.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto("/book?sport=cricket");
  await p2.locator('section[aria-labelledby="h-date"] button').nth(dateIndex).click();
  await expect(p2.locator(`button[data-time="${time}"]`)).toHaveAttribute("data-state", "BOOKED");
  await other.close();
});

test("1 phone, 1 offer: a second number on the same phone gets no discount", async ({ page }, info) => {
  await bookThroughReview(page, info, { dateIndex: 5 }); // first number on this phone: offer applied
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Start again" }).click();
  // Same browser (same phone), different new mobile number.
  await pickSlot(page, { dateIndex: 5 });
  await verifyPhone(page, `9${info.project.name === "mobile" ? 6 : 5}${String(Date.now()).slice(-8)}`);
  await expect(page.getByTestId("offer-not-eligible")).toContainText("already been used on this phone");
  await expect(page.getByTestId("offer-applied")).toHaveCount(0);
});

test("fully booked day offers the next day with free times", async ({ page }) => {
  // Every time of the chosen day is answered as booked; other days are real.
  let full = "";
  await page.route("**/api/availability?*", async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date")!;
    const res = await route.fetch();
    const body = await res.json();
    if (date === full) body.slots = body.slots.map((x: object) => ({ ...x, state: "BOOKED" }));
    await route.fulfill({ response: res, json: body });
  });
  await page.goto("/book?sport=cricket");
  await page.waitForLoadState("networkidle");
  const day = page.locator('section[aria-labelledby="h-date"] button').nth(10);
  full = istDate(10);
  await day.click();
  await expect(page.getByTestId("no-free-times")).toContainText("is fully booked");
  await page.getByTestId("no-free-times").getByRole("button", { name: /^Check / }).click();
  await expect(page.locator('button[data-fits="true"]').first()).toBeVisible();
  await expect(page.locator('section[aria-labelledby="h-date"] button').nth(11)).toHaveAttribute("aria-pressed", "true");
});

test("language switch shows Telugu and stays after a reload", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /switch to Telugu/ }).click();
  await expect(page.getByRole("heading", { name: "ఏ ఆట ఆడతారు?" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "ఏ ఆట ఆడతారు?" })).toBeVisible();
  await page.getByRole("button", { name: /switch to English/ }).click();
  await expect(page.getByRole("heading", { name: "What do you want to play?" })).toBeVisible();
});

test("monthly pass: pick a daily time, pay the advance, see the pass and no cancel button", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("rowheader", { name: /6 PM – 11 PM/ }).first()).toBeVisible(); // closing time, not midnight
  await page.goto("/pass");
  await page.waitForLoadState("networkidle");
  // Night hour on desktop, day hour on mobile, so both projects can run against the same database.
  const night = info.project.name !== "mobile";
  await page.locator('section[aria-labelledby="pass-start"] button').nth(1).click(); // from tomorrow
  const times = page.locator("button[data-pass-time]:enabled");
  const open = await times.evaluateAll((els) => els.map((e) => e.getAttribute("data-pass-time")!));
  const time = open.filter((x) => (x >= "18:00") === night && x !== "22:00").at(-1)!;
  const chip = page.locator(`button[data-pass-time="${time}"]`);
  await expect(chip).toContainText(night ? "₹13,000" : "₹9,000");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("pass-price")).toContainText("₹2,000");
  await expect(page.getByTestId("pass-policy")).toContainText("not refunded");
  await page.getByTestId("pass-book").click(); // says what is missing instead of failing
  await expect(page.getByText("Write your name to continue.")).toBeVisible();
  await page.getByLabel("Your name").fill("Pass Player");
  await verifyPhone(page, testPhone(info));
  await page.getByTestId("terms").check();
  await page.getByTestId("pass-book").click();
  await expect(page.getByTestId("hold-timer")).toBeVisible();
  await page.getByTestId("pay-button").click();
  await page.getByTestId("mock-success").click();
  await expect(page.getByRole("heading", { name: "Pass booked!" })).toBeVisible();
  await expect(page.getByTestId("booking-status")).toHaveText("Confirmed");
  await expect(page.getByTestId("pass-days-left")).toHaveText("30 days left");
  await expect(page.getByTestId("booking-dates")).toContainText("every day");
  await expect(page.getByRole("button", { name: /cancel/i })).toHaveCount(0);
  await page.goto("/my-bookings");
  await expect(page.getByText("Pickleball monthly pass")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "See your pass" })).toBeVisible();

});

test("my bookings lists the new booking with its balance", async ({ page }, info) => {
  const { code } = await bookThroughReview(page, info, { dateIndex: 6 });
  await page.getByTestId("mock-success").click();
  await expect(page.getByTestId("booking-status")).toHaveText("Confirmed");
  await page.goto("/my-bookings");
  await expect(page.getByRole("button", { name: "Upcoming (1)" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(code)).toBeVisible();
  await expect(page.getByText(/Paid ₹300 · Balance ₹\d+/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Cancel slot" })).toHaveAttribute("href", `/booking/${code}#cancel`);
});
