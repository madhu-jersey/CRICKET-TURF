# Security Report — Boundary Box Arena

**Scope:** full codebase review + testing of the Next.js turf booking site (box cricket + pickleball): public booking with phone OTP, ₹ advance payment (Razorpay / mock), WhatsApp messaging, owner/staff dashboard.
**Environment:** local only — embedded Postgres (PGlite, real Postgres 17 with the real migrations), mock OTP / WhatsApp / payment providers, isolated production build on `localhost:3100`. No production systems, real payment accounts or real phone numbers were used.
**Date:** 18 Nov 2026 · **Version tested:** `main` + the fixes in this report. **Follow-up round (SEC-33 → SEC-40):** same day, branch `security-review`; real Postgres 17 (embedded, 25 connections) added for race testing. **Third round (SEC-41 → SEC-43):** 19 Nov 2026 — admin recovery codes, admin pages tested on a phone screen, fresh code for refund cancels. **Fourth round (SEC-44 → SEC-48):** same day — defects found while writing `docs/ARCHITECTURE.md`. **Hardening round (SEC-49 onward):** branch `security-hardening`, the remaining risks from `docs/ARCHITECTURE.md` §15.

> Note: this site **keeps online advance payment** (owner decision), so the review covers both the "no payment" checklist (booking abuse, OTP flooding, access control) and the payment checks (fake/forged/replayed payments, refunds).

---

## 1. Summary

| Severity | Found | Fixed | Accepted risk | Needs owner action |
|---|---|---|---|---|
| Critical | 1 | 1 | – | – |
| High | 9 | 9 | – | – |
| Medium | 24 | 24 | – | – |
| Low | 25 | 25 | – | – |
| Info | – | – | 3 | 1 (Supabase RLS, if used) |

Counts include the follow-up rounds (SEC-33 → SEC-69). Turnstile is no longer "needs owner action": a live server now refuses to start without it.

**Overall risk after fixes: Low.** Every Critical, High and Medium issue is fixed and covered by an automated test. The code is **safe to go live once the go-live checklist (§5) is done**. The new startup check refuses to run a live (`DEMO_MODE=false`) server until the critical items are set.

**Tests (after the fourth round, 19 Nov 2026; superseded below):** 127 Vitest tests on PGlite (+10 race tests skipped there), **137/137 on real Postgres 17** (`npm run test:realdb`), **10/10 race tests** with 25 truly parallel connections (`npm run test:concurrency`), **33 Playwright tests** pass (desktop + mobile; 15 desktop-only tests skipped on mobile). All pass. `npm audit --omit=dev`: 0 vulnerabilities.

The most important findings were:
- **SEC-01 (Critical):** on a live site where `PAYMENT_PROVIDER` wasn't set, the demo "Simulate success" checkout still worked, so **anyone could book for free**.
- **SEC-02 (High):** in demo mode on a production server, a missing `APP_SECRET` fell back to a value printed in the source code. **Anyone could forge a verified-phone cookie** and book, view or cancel bookings as any customer.
- **SEC-06 / SEC-08 (High):** a fake `X-Forwarded-For` header bypassed every per-network limit, and there was no overall daily cap on OTP codes, so **one attacker could run up an unlimited WhatsApp/SMS bill**.

---

## 2. Attack surface

### Pages
| Route | Auth | Reads / writes |
|---|---|---|
| `/`, `/gallery`, `/book`, `/contact`, `/privacy`, `/terms`, `/refund-policy` | none | read settings, availability, gallery |
| `/booking/[code]` | none (code); owner-only actions need verified phone | read booking (first name + masked phone only); creates a payment order if the hold is live |
| `/my-bookings` | verified phone (cookie) | read own bookings |
| `/admin/login` | none | — |
| `/admin` (overview), `/admin/blocked`, `/pricing`, `/courts`, `/customers/*`, `/gallery`, `/messages`, `/settings`, `/audit` | admin session, **OWNER** | read/write config, customers, logs |
| `/admin/schedule`, `/admin/bookings`, `/admin/walk-in` | admin session, STAFF+ | bookings |

### API routes
| Method & path | Auth | Inputs | Effect |
|---|---|---|---|
| GET `/api/availability` | none · 90/min/IP | courtId, date | read slots |
| POST `/api/otp/send` | none · 3/number/15 min, 10/IP/h, daily cap, optional Turnstile | phone or bookingCode | sends OTP (costs money) |
| POST `/api/otp/verify` | none · 40/IP/h, 5 tries/code | phone/bookingCode, code | sets verified-phone cookie (30 min) |
| GET/DELETE `/api/session/phone` | cookie | — | read/clear verified phone; sets device-ID cookie |
| POST `/api/bookings` | **verified phone** · 30/IP/h + per-number limits | courtId, date, times, name, optIn, idempotencyKey | creates hold + payment order |
| POST `/api/bookings/[code]/pay` | none (code) · 40/IP/h | — | returns/creates payment order for a live hold |
| POST `/api/bookings/[code]/cancel` | **verified phone = booking owner** · 20/IP/h, 3/number/day | — | cancel + policy refund |
| GET `/api/my-bookings` | verified phone | — | own bookings |
| GET/POST `/api/my-bookings/whatsapp` | verified phone | optIn | WhatsApp opt-in/out |
| POST `/api/payments/verify` | checkout **HMAC signature** | orderId, paymentId, signature | confirms payment |
| POST `/api/payments/mock/simulate` | **dev / DEMO_MODE only** + mock provider | orderId, outcome | fires a signed mock webhook |
| POST `/api/webhooks/razorpay` | **X-Razorpay-Signature** on raw body | Razorpay event | confirm/fail payment (idempotent) |
| GET `/api/cron/expire-holds`, `/api/cron/send-reminders` | **CRON_SECRET** bearer | — | expire holds, reminders, retry messages |
| GET `/api/files/[id]` | none | uuid | serves re-encoded gallery images |
| POST/DELETE `/api/admin/login` | none (rate limited) | email, password | admin session |
| GET `/api/admin/availability`, GET/POST `/api/admin/bookings/[id]`, POST `/api/admin/walk-in` | admin STAFF+ · CSRF on writes | ids, actions | bookings (refunds OWNER-only) |
| GET `/api/admin/bookings/export` | **OWNER** | filters | CSV of customers (formula-escaped, max 5000 rows) |
| `/api/admin/blocks`, `/courts`, `/customers`, `/gallery`, `/holidays`, `/messages/[id]/retry`, `/pricing`, `/settings` | **OWNER** · CSRF on writes | Zod-validated bodies | config |

### Where the server trusts client data
Only: court id, date, start times, name, WhatsApp opt-in, idempotency key (all Zod-validated). **Price, discount, advance, status, source and refund amounts are always computed on the server**; extra fields are stripped by Zod (verified by SEC-26).

### Third-party calls (all server-side)
Razorpay Orders/Refunds API · WhatsApp Cloud API or BSP · MSG91 SMS · Cloudflare Turnstile siteverify (optional) · Supabase Storage REST (optional). Google Maps is an iframe embed only (no server fetch). **No server-side fetch of user-supplied URLs (no SSRF).**

### Secrets / env vars
`APP_SECRET`, `CRON_SECRET`, `DATABASE_URL`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `META_WA_TOKEN`, `BSP_API_KEY`, `MSG91_AUTH_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY` — all read only in server modules (`import "server-only"`). The only `NEXT_PUBLIC_` vars are `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, both meant to be public. `RAZORPAY_KEY_ID` reaches the browser by design (Razorpay publishable key).

---

## 3. Findings

### SEC-01 — Free bookings via the demo checkout on a live site · **Critical** · Fixed
- **Where:** `lib/providers/payment.ts:118`, `app/api/payments/mock/simulate/route.ts:19`, `lib/env.ts:59`
- **Reproduce:** run in production with `DEMO_MODE=false` and no `PAYMENT_PROVIDER` → provider defaults to mock → `POST /api/payments/mock/simulate {orderId, outcome:"success"}` returns a valid signature → booking confirmed.
- **Impact:** anyone could confirm bookings without paying. (CVSS-style: network, no auth, low complexity, integrity high.)
- **Fix:** the mock provider and the simulate endpoint are refused unless running in dev or `DEMO_MODE=true` (double gate). The startup check also refuses `PAYMENT_PROVIDER≠razorpay` on a live site.
- **Test:** `abuse.test.ts › SEC-01/02 › mock payment provider and the simulate endpoint are refused`

### SEC-02 — Built-in fallback secret in production demo mode · **High** · Fixed
- **Where:** `lib/env.ts:18`
- **Reproduce:** `NODE_ENV=production DEMO_MODE=true`, no `APP_SECRET` → tokens are signed with the string in the repo → forge `bba_vp` for any phone.
- **Impact:** an attacker could book, view or cancel any customer's bookings, and forge mock-payment signatures.
- **Fix:** `APP_SECRET` (≥ 32 chars) is mandatory whenever `NODE_ENV=production`, demo or not.
- **Test:** `abuse.test.ts › APP_SECRET is mandatory in production even in demo mode`

### SEC-03 — No go-live guard (demo admins, mock OTP, missing secrets) · **High** · Fixed
- **Where:** `lib/startup-checks.ts`, `instrumentation.ts`
- **Reproduce:** deploy with `DEMO_MODE=false` but forget to change `owner@demo.com / Demo@1234` (published in the README) or leave `OTP_PROVIDER=mock`.
- **Impact:** dashboard takeover with public credentials, or OTP codes shown to anyone.
- **Fix:** on a live server, startup **refuses to run** if any of these hold: `APP_SECRET`/`CRON_SECRET` are missing or weak, there's no `DATABASE_URL`, payment or OTP is still on the mock, the site isn't on an https URL, or any demo admin still accepts `Demo@1234`.
- **Test:** `abuse.test.ts › startup check lists every unsafe live setting`

### SEC-05 — Customer phone number and full name exposed to anyone with a booking code · **Medium** · Fixed
- **Where:** `lib/booking/service.ts:259` (`holdResponseFor` prefill), `app/(site)/booking/[code]/page.tsx:53`
- **Reproduce:** `POST /api/bookings/BBA-XXXX/pay` → JSON contained `prefill.phone` = full number; the booking page payload did too.
- **Impact:** anyone who saw a shared booking link learned the customer's mobile number.
- **Fix:** anonymous callers get first name only and no phone; the verified owner still gets prefill. The page shows a masked phone.
- **Test:** `http.spec.ts › SEC-27`, `abuse.test.ts › anyone holding the code does not get the customer's phone number`

### SEC-06 — Rate limits bypassed with a spoofed `X-Forwarded-For` · **High** · Fixed
- **Where:** `lib/ratelimit.ts:37`
- **Reproduce:** send `X-Forwarded-For: <random>` on each request → each gets a fresh per-IP bucket.
- **Impact:** unlimited OTP sends (money) and booking attempts from one machine.
- **Fix:** the client IP comes from the platform header (`x-vercel-forwarded-for` / `x-real-ip`, which Vercel overwrites), otherwise the right-most XFF entry (added by our own proxy). Never the left-most.
- **Test:** `abuse.test.ts › SEC-06 client IP can't be spoofed`

### SEC-07 — Rate limiter race let bursts exceed limits · **Medium** · Fixed
- **Where:** `lib/ratelimit.ts:9`
- **Reproduce:** 20 parallel requests with limit 5 → more than 5 passed (count-then-insert).
- **Fix:** check-and-record runs in one transaction under a per-key `pg_advisory_xact_lock`.
- **Test:** `abuse.test.ts › rate limiter is atomic: 20 parallel hits with limit 5 → exactly 5 allowed`

### SEC-08 — OTP cost abuse: no global cap, per-number race, no verify limit · **High** · Fixed
- **Where:** `lib/otp-service.ts:21`, `app/api/otp/verify/route.ts:10`
- **Reproduce:** rotate through many numbers (and spoofed IPs) → unlimited paid messages; 10 parallel sends to one number issued > 3 codes.
- **Impact:** a large WhatsApp/SMS bill.
- **Fix:** atomic per-number (3/15 min) and per-IP (10/h) limits; **global daily cap** (`Settings.otpDailyCap`, default 300) that pauses codes and sends the owner one WhatsApp alert per day; per-IP limit on verification (40/h). Codes stay hashed (HMAC bound to the phone), expire in 5 min, lock after 5 tries, and are single use.
- **Test:** `abuse.test.ts › 10 parallel sends to one number → only 3 codes issued`, `› global daily cap … alerts the owner once`, `tests/integration › locks a code after 5 wrong attempts`

### SEC-09 — No bot protection on "send code" · **Medium** · Fixed (owner must enable)
- **Where:** `lib/turnstile.ts`, `app/api/otp/send/route.ts:18`, `components/booking/otp-verify.tsx`
- **Fix:** optional Cloudflare Turnstile. With `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` set, the widget appears and the server verifies the token before sending. It fails closed: if verification can't be reached, no code is sent.
- **Status:** Needs owner action (create the free Turnstile keys).

### SEC-10 — Slot squatting / book-and-cancel cycling · **High** · Fixed
- **Where:** `lib/booking/service.ts:38` (`enforceBookingLimits`), `app/api/bookings/[code]/cancel/route.ts:18`
- **Reproduce:** one verified number could keep 3 unpaid 10-minute holds forever and book, cancel and rebook without limit; confirmed bookings had no per-number cap.
- **Impact:** one person could block prime evening slots for real customers.
- **Fix (configurable in Settings):** max **2 upcoming bookings** per number (confirmed + live holds); max **4 new bookings per number per 24 h**, cancelled ones included; max **3 customer cancellations per number per day**; 20 cancels/IP/h; 30 booking attempts/IP/h, which also alerts the owner. The checks run inside the hold transaction with the customer row locked.
- **Test:** `abuse.test.ts › max 2 upcoming bookings per number`, `› … counts cancelled ones (book-and-cancel cycling)`

### SEC-11 — Booking codes guessable at scale · **Medium** · Fixed
- **Where:** `lib/booking/service.ts:30`, `app/(site)/booking/[code]/page.tsx:42`
- **Reproduce:** 6 characters from a 31-symbol alphabet (≈ 8.9 × 10⁸) with no limit on page views → scanning is practical.
- **Fix:** 8 characters (≈ 8.5 × 10¹¹, random via `crypto.randomInt`), 60 booking-page views per IP per 10 min, minimal info shown.
- **Test:** `abuse.test.ts › new booking codes are 8 random characters`

### SEC-12 — No-show abuse had no consequence · **Medium** · Fixed
- **Where:** `lib/booking/service.ts:642`, `app/api/admin/customers/route.ts`
- **Fix:** after `noShowBlockThreshold` no-shows (default 3, 0 = off) the number is blocked from online booking. The message is generic ("please call the venue") and doesn't reveal the reason. Phone formats are normalised to `+91XXXXXXXXXX` before lookup, so `+91`, spaces and a leading 0 can't dodge the block. The owner can block or unblock from the customer page.
- **Test:** `abuse.test.ts › 3 no-shows block the number, in every phone format`

### SEC-13 — bcrypt cost 10 · **Low** · Fixed
- **Where:** `lib/auth/admin.ts:21` — cost raised to 12 (configurable via `BCRYPT_COST`). Login stays rate limited (5/account/15 min, 20/IP/15 min) with a generic error and constant-time dummy-hash comparison for unknown emails.

### SEC-14 — Staff could issue refunds and export all customer data · **Medium** · Fixed
- **Where:** `app/api/admin/bookings/[id]/route.ts:52`, `app/api/admin/bookings/export/route.ts:6`
- **Fix:** cancelling with any refund and the CSV export are now **OWNER-only** on the server, and the buttons are hidden for staff.
- **Test:** `http.spec.ts › SEC-14` (anonymous → 401 on all 17 admin routes; STAFF → 403 on all OWNER routes + refund; missing or wrong CSRF → 403)

### SEC-15 — WhatsApp template parameter injection · **Low** · Fixed
- **Where:** `lib/messaging/templates.ts:78`
- **Fix:** all template params are flattened to one line (Meta rejects newlines and tabs) and length-capped; names lose `http(s)://`, `www.` and `<>{}` so they can't smuggle links into a business message.
- **Test:** `abuse.test.ts › WhatsApp params can't break the template or add links`

### SEC-16 — Availability endpoint unthrottled · **Low** · Fixed
- `app/api/availability/route.ts:15`: 90 requests/min per IP via an in-memory limiter (no DB write per poll). Queries are indexed and per court/day.

### SEC-17 — Full Razorpay webhook payload stored · **Low** · Fixed
- `lib/booking/service.ts:400`: only `event, id, order_id, amount, status, method` are stored. Email, contact and VPA are dropped. (Razorpay never sends full card numbers.)

### SEC-18 — Phones and OTP-bearing text in server logs; no WhatsApp opt-out · **Medium** · Fixed
- **Where:** `lib/security.ts:52`, `lib/providers/messaging.ts:32`, `app/api/my-bookings/whatsapp/route.ts`, `app/api/admin/customers/route.ts`
- **Fix:** logs show `+91 98XXXXXX21` and never message bodies. Customers can turn WhatsApp off or on in My Bookings, and the owner can do it on the customer page. Opt-in time is stored and changes are audited. Real OTP providers mask the code in the outbox.

### SEC-19 — No request body size limit · **Low** · Fixed
- `lib/errors.ts:74`: JSON bodies over 32 KB are rejected (declared `Content-Length` and actual size). Uploads are capped at 4 MB.
- **Test:** `abuse.test.ts › oversized JSON bodies are rejected`, `http.spec.ts › SEC-19`

### SEC-20 — Gallery uploads kept EXIF/GPS and had no dimension limit · **Medium** · Fixed
- **Where:** `lib/storage.ts:28`
- **Fix:** magic-byte check (JPG/PNG/WebP/AVIF only; SVG and HTML rejected), then **re-encoded with sharp** to WebP. This strips all metadata, rejects images over 40 MP (decompression bombs) and caps size at 2400 px. File names and ids are server-generated UUIDs (no path traversal). Upload and delete are OWNER-only.
- **Test:** `abuse.test.ts › re-encoding strips EXIF/GPS metadata`, `› rejects non-images even with an image extension`

### SEC-21 — Missing CSP, HSTS, Permissions-Policy; framing allowed same-origin · **Medium** · Fixed
- **Where:** `proxy.ts:4`, `next.config.ts`
- **Fix:**
  - **CSP:** per-request nonce with `script-src 'self' 'nonce-…' 'strict-dynamic'` plus Razorpay and Turnstile, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and in production `upgrade-insecure-requests`.
  - **Other headers:** `X-Frame-Options: DENY`, HSTS (production), `Permissions-Policy`, `nosniff`, `Referrer-Policy`.
  - **Admin:** `X-Robots-Tag: noindex` and `Cache-Control: no-store` on admin pages.
  - **No leaks:** no `X-Powered-By`, and no browser source maps.
- **Test:** `http.spec.ts › SEC-21 security headers are present`

### SEC-22 — CSV formula injection with leading spaces · **Low** · Fixed
- `lib/csv.ts`: cells starting with `= + - @ tab CR`, **even after spaces**, are prefixed with `'`; every cell is quoted.
- **Test:** `abuse.test.ts › CSV cells can't run as spreadsheet formulas`, `http.spec.ts › SEC-22` (XSS payloads in name/notes → no script runs in admin views; CSV escaped)

### Follow-up round (SEC-33 → SEC-40)

### SEC-33 — Real-parallel bookings deadlocked and surfaced raw database errors · **High** · Fixed
- **Proof:** the first run of 50 parallel bookings on a real multi-connection Postgres (PGlite had hidden this, it runs one query at a time) took up to 60 s and some requests failed with raw `40P01 deadlock detected` errors instead of "slot taken". Cause: two transactions each flipping stale holds and inserting on the same court/day could lock rows in opposite orders.
- **Fix:** every booking write for a court/day first takes `pg_advisory_xact_lock(hashtext(court|day))` (holds, walk-ins, late payment confirmation), and the transactions are wrapped in `transactionWithRetry` (retries `40P01` / `40001` up to 4 times). The exclusion constraint is still the final guard.
- **Test:** `tests/concurrency/races.test.ts` — 50 parallel → exactly 1 OK + 49 "slot taken", under 15 s, with a check that the requests really overlapped. Test DB helper refuses non-local hosts (`followup.test.ts › SEC-33`).

### SEC-34 — One shared OTP daily cap let an attacker lock out returning customers; Turnstile was optional and unchecked · **Medium** · Fixed
- **Proof:** with a single cap, burning it with fresh numbers stopped every customer from logging in for the rest of the day. Turnstile responses were accepted without checking the hostname or action.
- **Fix:** two pools — **new numbers (200/day)** and **returning numbers (300/day**, confirmed or completed booking in the last 90 days). Owner gets one WhatsApp alert at 80% and one at 100% per pool per day; Overview shows today's counts; owner-only **Raise today's cap** (audited) adds to both pools for today. Turnstile siteverify must match `TURNSTILE_HOSTNAMES` and action `otp_send`, fails closed, and a live server refuses to start without the keys.
- **Tests:** `followup.test.ts › SEC-34` (pool exhaustion doesn't block a returning customer, boost is today-only, hostname/action, startup), `abuse.test.ts` (80/100 alerts once each).

### SEC-35 — Every booking needed a new paid OTP, even from a known device · **Low** · Fixed (cost + abuse)
- **Fix:** after a successful OTP, a 90-day HMAC-signed device cookie bound to that phone and the customer's `trustEpoch`. Same phone on the same device skips the code. Revoked when the customer is blocked (manually or by the no-show rule) or when the owner presses **Sign out trusted devices**.
- **Test:** `followup.test.ts › SEC-35` (wrong phone rejected, revoked by block).

### SEC-36 — Per-network limits were hardcoded and showed a bare error · **Medium** · Fixed
- **Fix:** Settings → Network limits: OTP send 30/h, OTP verify 60/h, booking 60/h, cancel 30/h per IP. The customer sees "Too many requests from your network… call us on <venue phone>". The server logs a masked IP (`203.0.113.x`) and writes one `security.ip_limit` audit entry per IP per hour.
- **Tests:** `followup.test.ts › SEC-36` (limits come from Settings; per-number limits still apply when the IP limit is high).

### SEC-37 — Availability limiter was per-instance, and every poll recomputed the grid · **Medium** · Fixed
- **Fix:** the limiter now uses a shared store (Postgres `Counter` table with an atomic UPSERT, or Upstash if configured), so limits hold across serverless instances. Availability is cached for 12 s and invalidated (shared `CacheVersion` bump) on hold, payment, cancel, walk-in, block and hold expiry.
- **Tests:** `followup.test.ts › SEC-37` (limit holds across two limiter clients; cache reused then invalidated), 20 parallel limiter hits → exactly 5 (`races.test.ts`).

### SEC-38 — No admin password change/reset; owner couldn't manage staff · **Medium** · Fixed
- **Fix:** `/admin/account` (change password: 10+ chars, not common, not the email; signs out other sessions and revokes trusted devices). `/admin/forgot`: same answer for any email; 6-digit code to the registered phone, stored hashed, 10 min, single use, 5 tries, rate limited. `/admin/team` (owner only): create staff with a temporary password (forced change at first login), reset, disable/enable, set phone. `AdminUser.phone` added by migration 0006.
- **Tests:** `followup.test.ts › SEC-38`, `http.spec.ts › SEC-38` (identical forgot-password answers), `http.spec.ts › SEC-14` (staff get 403 on the new owner routes).

### SEC-39 — Dashboard login was password-only · **High** · Fixed
- **Fix:** after the password, a 6-digit code to the admin's phone (WhatsApp, SMS fallback); "Trust this device" for 30 days, revoked by any password change or reset. Codes are bound to one admin and purpose, single use, 5 tries, and don't count against customer OTP caps. On by default for a live site; `ADMIN_2FA_REQUIRED=false` turns it off with a startup warning. The browser test server now runs with 2FA on.
- **Tests:** `followup.test.ts › SEC-39`, `http.spec.ts › SEC-39` (no session before the code, wrong code rejected, trusted device skips it, password change revokes trust), `admin.spec.ts` (real login in the browser).

### SEC-40 — Cancellation/refund rules were written in several places and could disagree · **Low** · Fixed
- **Fix:** one source — Settings (`cancelCutoffHours`, `refundCutoffHours`, `refundPercentBeforeCutoff`, `refundPercentAfterCutoff`) → `lib/policy.ts` → `/refund-policy`, FAQ, booking form, booking status/cancel page, `booking_confirmed` and `booking_cancelled` messages, and the server-side refund calculation.
- **Tests:** `followup.test.ts › SEC-40` (wording from Settings; a grep test fails if cutoff hours or refund percentages are hardcoded), `http.spec.ts › SEC-40` (change Settings → every page shows the new rule, then restored).

### Third round (SEC-41 → SEC-43)

### SEC-41 — Losing the phone locked an admin out of two-step login · **Medium** · Fixed
- **Proof:** with 2FA on (SEC-39), an admin whose phone was lost, stolen or out of credit had no way in except the owner editing the database; for the owner themselves there was no way at all.
- **Fix:** 10 single-use recovery codes per admin (format `ABCDE-FGHJK`, 31-character alphabet without look-alikes, `crypto.randomInt` so no bias; ~49.5 bits each). Made at the admin's first two-step login (claimed atomically so two parallel logins can't make two sets) and **shown once**, with copy/download and an "I've saved them" step. Stored only as HMAC-SHA256 keyed with `APP_SECRET` and bound to the admin, so a database leak alone doesn't give usable codes. A code works only on a live password-checked login challenge (so a code alone can't log anyone in), counts against that challenge's 5 tries, works once (atomic `UPDATE … WHERE usedAt IS NULL`), and never trusts the device. **My account → Recovery codes** shows how many are left and makes a new set (current password required; every old code is deleted). Every creation, regeneration and use is audit-logged; each use sends the owner a WhatsApp alert naming the account and the number of codes left.
- **Tests:** `tests/security/recovery-refund.test.ts › SEC-41` (10 distinct codes, no plaintext stored, one set under parallel first logins, single use, A's code can't finish B's login, needs a live challenge, locks after 5 tries, regenerate replaces all, audit + owner alert); `http.spec.ts › SEC-41` (codes returned at first 2FA login only, recovery login works and doesn't trust the device, reuse refused, regenerate needs the password and old codes stop working); the new route is in the `SEC-14` access-control list.

### SEC-42 — Admin pages were only tested on desktop; several controls were too small to tap · **Low** · Fixed
- **Proof:** running the admin tests on the mobile project (Pixel 7) with a check for sideways scrolling and tap targets under 44×44 px found: schedule toolbar buttons and date picker 32–36 px tall, the slot sheet's Close link ~20 px, walk-in radio buttons and checkbox 13×13 px, the "View" link after a walk-in 39 px wide, bookings-page Export / + Walk-in / paging links 34–38 px tall, booking-drawer buttons and inputs 36–40 px, the settings "Raise today's limits" button 40 px. (Not a security hole, but staff at the ground mis-tapping booking and refund controls is an operational risk.)
- **Fix:** all of those are at least 44 px on phones (desktop sizes unchanged); radios/checkboxes use their whole label as the target. The schedule test also exposed a race in the test itself (clicking a booking while the page was still changing day), fixed by waiting for the URL.
- **Tests:** `tests/e2e/admin-panels.spec.ts` — schedule (move days, open a booking), walk-in, bookings list (search, open the drawer) and settings (save, reload, restore) on **desktop and mobile**; on mobile every page and drawer must have no sideways scroll and no interactive element under 44×44 px (inline text links exempt, as in WCAG 2.5.8).

### SEC-43 — A remembered device was enough to cancel and take a refund · **Medium** · Fixed
- **Proof:** after SEC-35, anyone holding a customer's unlocked phone/browser for 90 days could cancel a paid booking and trigger a refund without a new code.
- **Fix:** the verified-phone cookie now records how the phone was verified (`otp` or `trusted`) and when. A customer cancel that would refund money needs a code typed in the last **10 minutes**; otherwise the server answers `FRESH_OTP_REQUIRED` and nothing changes. "Send code" with `fresh: true` skips the remembered-device shortcut. The check runs in the route (before the 3-cancels-a-day counter, so a refused try doesn't use one up) and again inside the locked cancel transaction, using the exact refund that would be paid. Cancels with nothing to refund (inside the cutoff, or nothing paid online) behave as before. Old cookies without the new fields count as "not fresh". The cancel screen asks for a new code whenever a refund is due. Staff/owner cancels are unchanged.
- **Tests:** `recovery-refund.test.ts › SEC-43` (refused without a fresh code with no change to booking or payment; works with one; no-refund cancels unaffected; admin cancels unaffected; 10-minute window; legacy tokens); `http.spec.ts › SEC-43` (remembered device → 401 `FRESH_OTP_REQUIRED`, booking still confirmed; fresh code → refund; walk-in with no online payment → cancel works on the remembered device); `booking.spec.ts › cancel with refund` (the browser flow now asks for a new code).

### Fourth round (SEC-44 → SEC-48)

Found while writing `docs/ARCHITECTURE.md` from the code (SEC-44 → SEC-47); SEC-48 was exposed by the new SEC-47 test on real Postgres.

### SEC-44 — Gallery images stored in the database never loaded · **Medium** · Fixed
- **Proof:** with the default `STORAGE_PROVIDER=db`, `lib/storage.ts` saves uploads with the URL `/api/files/<id>`, but no such route existed (git history shows it never did). Every uploaded photo was a broken image. Supabase-hosted photos would also have been rejected by `next/image` (host not in `remotePatterns`).
- **Fix:** `app/api/files/[id]/route.ts` serves stored files: UUID ids only, only `image/*` rows (all are WebP re-encoded by `sanitizeImage()`), `Cache-Control: public, max-age=31536000, immutable`, `nosniff`, `default-src 'none'` CSP, `Cross-Origin-Resource-Policy: same-origin`. `next.config.ts` allows `*.supabase.co/storage/v1/object/public/**`.
- **Tests:** `tests/security/review-fixes.test.ts › SEC-44` (stored → served as WebP; unknown and path-like ids 404); `http.spec.ts › SEC-44` (owner uploads a JPEG with EXIF → served as WebP without the metadata → the Next.js image optimiser loads it → after delete it 404s).

### SEC-45 — A failed automatic refund after a late payment was lost · **High** · Fixed
- **Proof:** in `confirmPayment()`, the refund for a late payment whose slot was taken ran after the transaction committed. If the Razorpay refund call failed, the webhook returned 500; Razorpay's retry then found the payment `PAID` and returned `ALREADY_PROCESSED`, so the refund was never retried, nothing was audit-logged and nobody was told. The customer's money stayed with the venue. Separately, two refunds of one payment running at once (e.g. a retry and an owner's manual refund) could both call the provider.
- **Fix:** a failed refund (late payment, customer cancel, admin cancel) records the amount still owed in the new `Booking.refundPendingAmount` (migration 0008), writes `booking.refund_failed`, and alerts the owner (once per booking per day). The webhook returns 200. The 15-minute cron's `retryPendingRefunds()` claims each pending amount with a compare-and-set, refunds, and puts back whatever still fails. Each refund now reserves its amount on the Payment row (`refundAmount + x ≤ amount`) before calling the provider and releases it on failure, so no combination of retries and manual refunds can pay back more than was paid. An owner's manual refund also settles the pending amount. The admin drawer shows "Refund pending", and the customer is told the refund will be retried.
- **Tests:** `review-fixes.test.ts › SEC-45` (late payment with a failing provider → webhook succeeds, pending 300, audit + alert; retry while still failing keeps it; retry after recovery refunds and notifies once; manual refund settles the pending amount so the cron doesn't pay again); `races.test.ts` (3 cron retries + 3 owner refunds in parallel → the provider is called once, ₹300 refunded in total).

### SEC-46 — WhatsApp OTP failures were reported as "code sent" · **Medium** · Fixed
- **Proof:** `WhatsAppOtp.send()` queued the message and returned success even when all three delivery attempts failed (the outbox swallows errors). Customers saw "code sent" and waited for a code that never came, and the admin login's SMS fallback (which only ran when sending threw) could never run — with WhatsApp down, admins with 2FA were locked out.
- **Fix:** `dispatchMessage()` returns the final status; `WhatsAppOtp` throws `PROVIDER_ERROR` when delivery failed. `lib/providers/otp.ts › deliverOtpCode()` is shared by customer OTPs and admin codes: the configured channel first, MSG91 SMS if that fails and its keys are set. If every channel fails, the customer's new code is withdrawn and they see an error.
- **Tests:** `review-fixes.test.ts › SEC-46` (WhatsApp down, no SMS → `PROVIDER_ERROR`, code withdrawn, outbox row FAILED after 3 attempts; WhatsApp down with MSG91 → code sent by SMS; admin login code: error without SMS, SMS with it).

### SEC-47 — A blocked slot and a booking could be created for the same time · **Medium** · Fixed
- **Proof:** blocks are not part of the `no_overlap` exclusion constraint. `createBlocks()` checked for overlapping bookings without any lock, and holds read the slot grid before their transaction, so a block and a hold created at the same moment could both succeed. With the fix removed, the new race test failed 3 runs out of 3 (e.g. "19:00: block OK and 1 of 6 holds OK").
- **Fix:** `createBlocks()` takes the same court-day advisory locks as holds and walk-ins (every IST day a block touches, in sorted order), and holds and walk-ins re-check blocks inside their transaction after the lock (`assertNotBlocked()`).
- **Tests:** `races.test.ts` — 5 rounds of 6 holds + 1 block in parallel on real Postgres: either the block wins and no hold does, or exactly one hold wins and the block is refused.

### SEC-48 — Creating a blocked slot crashed on real Postgres · **Medium** · Fixed
- **Proof:** the SEC-47 test on Postgres 17 failed with `ERR_INVALID_ARG_TYPE` from `createBlocks()`: a JavaScript `Date` was embedded in a raw `sql` fragment. PGlite (used by `npm test` and the e2e server) accepts it; postgres-js (production) does not. On a live site the owner could not block any slot.
- **Fix:** the overlap check uses typed Drizzle operators (`or` / `and` / `gt`). No other raw `sql` fragment embeds a date.
- **Tests:** `races.test.ts` exercises `createBlocks()` on Postgres 17 (CI `concurrency` job). Lesson recorded in `docs/ARCHITECTURE.md` §15: run `npm run test:realdb` before every release, not only `npm test`.

### Hardening round — P1: money and OTP (SEC-49 → SEC-51)

### SEC-49 — A refund retry after a timeout could refund twice · **High** · Fixed
- **Proof:** `refundSinglePayment()` released its reservation whenever the provider call threw. A timeout (or network error, or Razorpay 5xx) can mean Razorpay already made the refund, so the cron's retry would refund again — for a full refund the reservation guard stopped the second one only because nothing was left, but for partial refunds (e.g. a 50 % policy) a second refund fitted within the captured amount. Pending refunds were also retried forever.
- **Fix:** every gateway refund gets a fresh key (`rf_…`), stored on the Payment with the amount and time **before** the call (the same atomic update that reserves the amount, and only if no other refund of that payment is in flight). The key goes to Razorpay as `receipt` and `notes.refund_key`. Timeouts, network errors and 5xx raise `ProviderOutcomeUnknown`: the reservation and key are **kept**. The cron's new `reconcileInFlightRefunds()` (in-flight refunds older than 1 minute) calls `GET /v1/payments/{id}/refunds` and matches the key: found → recorded as done; not found → reservation released, then retried normally. 4xx answers are definite failures and release at once. Pending refunds give up after 20 failed attempts or 24 hours: the booking is marked `refundNeedsManual` (migration 0009), retries stop, the owner gets one alert, and the Overview shows "Refunds needing attention" with a "Mark refunded" action (owner, audit-logged `booking.refund_marked_manual`).
- **Tests:** `tests/security/hardening-p1.test.ts › SEC-49` — timeout but the refund exists → found by key, provider called once (also when the retry runs before the reconcile); timeout and no refund → released and retried exactly once; in-flight refunds younger than a minute untouched; 20 failures → needs manual, exactly 20 provider calls, one alert, owner records it; 24 h → needs manual.

### SEC-50 — OTP fallback to SMS took up to ~48 s when WhatsApp was failing · **Medium** · Fixed
- **Proof:** WhatsApp OTPs went through the outbox's three attempts with 15 s timeouts and 1 s + 2 s backoff sleeps before `deliverOtpCode()` could fall back to SMS.
- **Fix:** OTPs use `dispatchOnce()`: one attempt with a 5 s deadline (`OTP_WHATSAPP_TIMEOUT_MS`), no sleeps; then SMS straight away. Other messages keep the background retries.
- **Tests:** `hardening-p1.test.ts › SEC-50` — a WhatsApp provider that hangs for 10 s: SMS is called between 4.5 s and 6.5 s, the whole request finishes in under 8 s, the outbox row is `FAILED` after 1 attempt.

### SEC-51 — `/api/files/[id]` served any stored image and had no rate limit · **Low** · Fixed
- **Fix:** files are served only if a `GalleryImage` row points at them (`storageKey = 'db:<id>'`); 300 requests per minute per network (shared fixed window) → 429 with `Retry-After`.
- **Tests:** `hardening-p1.test.ts › SEC-51` — a StoredFile with no gallery entry is 404 and is served once it belongs to the gallery; 300 requests pass, the 301st is 429, another network is unaffected.

### Hardening round — P2: go-live blockers (SEC-52 → SEC-56)

### SEC-52 — A deploy could run against a database missing migrations · **Medium** · Fixed
- **Proof:** migrations were a manual step; the dev server failed with "column does not exist" after 0006, 0007 and 0008 until restarted with the new schema. Nothing stopped two migration runs overlapping.
- **Fix:** `db/migration-list.ts` lists every expected migration (a test keeps it equal to `db/migrations/`; the .sql files may not be bundled on Vercel). A live server checks `_migrations` at startup and refuses to start, naming each missing file. `npm run deploy:migrate` applies migrations on one connection under `pg_advisory_lock` (fixed key), never seeds. New manual-only workflow `migrate-production` (typed confirmation, `production` environment, `PRODUCTION_DATABASE_URL` secret). README order: migrate → deploy.
- **Tests:** `tests/security/hardening-p2.test.ts › SEC-52` (list equals the folder; a deleted `_migrations` row → the startup check names it and exits 1); `tests/concurrency/deploy-migrate.test.ts` (two parallel `deploy:migrate` processes on a fresh Postgres database: both exit 0, one applies, one finds nothing to do, every migration recorded once).

### SEC-53 — No safe way to create or recover owner accounts on a live database · **Medium** · Fixed
- **Proof:** the only built-in way to get an owner was `db:seed` (demo admins + demo bookings) or hand-written SQL; if the owner lost both phone and recovery codes, recovery needed direct database edits.
- **Fix:** `npm run admin:create` (hidden password prompt, password rules, Indian mobile required, refuses if an active OWNER exists unless `--force`), `npm run admin:remove-demo` (deactivates and signs out the demo accounts), `npm run admin:recover` (temporary password + forced change, bumps `trustEpoch`, deletes sessions and recovery codes, optional new phone, audited). Logic in `lib/admin/tools.ts`, CLI in `scripts/admin.ts`.
- **Tests:** `hardening-p2.test.ts › SEC-53`; also run by hand against a throwaway database (create, weak password refused, remove-demo, recover).

### SEC-54 — Money problems weren't alerted · **Medium** · Fixed
- **Fix:** every `payment.amount_mismatch` sends the owner a WhatsApp alert (the booking stays unconfirmed). Webhooks with a bad signature are counted per clock hour (shared counter); above 5 in an hour the owner gets one alert for that hour (e.g. a wrong `RAZORPAY_WEBHOOK_SECRET` after rotating keys).
- **Tests:** `hardening-p2.test.ts › SEC-54` (mismatch → one alert, booking still pending, a duplicate event doesn't alert again; 9 bad signatures → exactly one alert; 5 → none).

### SEC-55 — No error tracking or health check · **Low** · Fixed
- **Fix:** optional `SENTRY_DSN`: unexpected route-handler errors and page errors (`instrumentation.ts › onRequestError`) are sent via Sentry's envelope API (no SDK) with phone numbers and e-mails masked, path without query string, and no bodies, headers or cookies; a live server warns at startup if it's unset. `GET /api/health` → `ok` 200 when `select 1` answers within 2 s, else `unavailable` 503; no auth, no data. README: UptimeRobot setup.
- **Tests:** `hardening-p2.test.ts › SEC-55` (scrubbing; nothing sent without a DSN; envelope endpoint, auth header and scrubbed body with one; startup warning; health 200 / 503 when the DB hangs (answers in under 3 s) / 503 when it errors).

### SEC-56 — Scheduled jobs assumed Vercel Pro · **Low** · Fixed (documented)
- **Finding:** Vercel Hobby is for non-commercial use and rejects per-minute schedules. Checked: hold expiry is lazy (crons only tidy up), reminders go to any confirmed booking starting within 2 h without one (so an hourly or late run still sends them, once), refund reconcile/retry and stuck-message retry are idempotent.
- **Fix:** README documents Vercel Pro, Supabase `pg_cron` + `pg_net` (SQL included) and cron-job.org (bearer header), and that hourly is enough.
- **Tests:** `hardening-p2.test.ts › SEC-56` (a run 90 minutes before start sends the reminder; the next hourly run doesn't resend).

### Hardening round — P3: smaller fixes (SEC-57 → SEC-63)

### SEC-57 — Unblocking a customer didn't reset their no-show count · **Low** · Fixed
- **Fix:** `Customer.noShowResetAt` (migration 0010) is set when the owner unblocks; auto-block counts only no-shows for slots after it.
- **Tests:** `hardening-p3.test.ts › SEC-57` (3 no-shows block; after unblock the next no-show doesn't re-block — before the fix the count would have been 4).

### SEC-58 — Limiter cleanup ran randomly inside user requests · **Low** · Fixed
- **Proof:** `hitRateLimit()` deleted old rows on ~2 % of requests and the counter store on ~1 %; the counter cleanup used the real clock, which also made a test flaky.
- **Fix:** the 15-minute cron's `cleanupLimiterTables()` deletes `RateLimitHit` rows older than 48 h and expired `Counter` rows, at most 10 000 of each per run; the random cleanups are gone.
- **Tests:** `hardening-p3.test.ts › SEC-58` (old removed, recent kept, batch size respected).

### SEC-59 — Bookings were never marked completed automatically · **Low** · Fixed
- **Fix:** Settings `autoCompleteHours` (default 6, 0 = off; editable in Settings). The cron marks `CONFIRMED` bookings `COMPLETED` that long after they end; it never sets `NO_SHOW`, so auto-blocking counts only staff-marked no-shows. Staff can still switch COMPLETED ↔ NO_SHOW.
- **Tests:** `hardening-p3.test.ts › SEC-59`.

### SEC-60 — Price, hours and holiday edits could show stale prices for up to 12 s · **Low** · Fixed
- **Fix:** cache entries also carry `availcfg:<court>` and `availcfg:all` versions; pricing and courts edits bump the court's version, holiday and Settings edits bump the global one.
- **Tests:** `hardening-p3.test.ts › SEC-60` (cached value served, then the new price/holiday immediately after invalidation); `http.spec.ts › SEC-60` (owner edits prices → the very next `/api/availability` shows them).

### SEC-61 — The booking form could open payment for a price the customer hadn't seen · **Medium** · Fixed
- **Proof:** the server always charges its own price, and the form showed the server's amounts after the hold — but the payment window opened automatically, so a price changed between grid load and "Pay" (or an offer no longer applying) went unnoticed.
- **Fix:** if the hold's total or advance differs from what the form showed, a "Price updated" notice shows both amounts and payment waits for the customer.
- **Tests:** `http.spec.ts › SEC-61` (browser: the owner changes every cricket price after the grid loaded → notice with the old and new totals, booking held at the server's price, payment not opened).

### SEC-62 — Raw SQL audit (the SEC-48 bug class) · **Low** · Fixed (guarded)
- **Audit:** all 32 raw `sql` fragments in app code checked. None embeds a JS `Date`; the one date value (`refundPendingSince`) is passed as `now.toISOString()::timestamptz`. Every other interpolation is a column, a number or a string.
- **Guard:** `tests/unit/raw-sql.test.ts` scans every raw fragment and fails on date-like values that aren't converted, so the bug can't come back unnoticed; the realdb suite (in `release:check` and CI) runs every fragment on Postgres 17.

### SEC-63 — Remaining admin pages had small tap targets · **Low** · Fixed
- **Proof:** the mobile check, extended to overview, pricing, courts, gallery, team, audit, message outbox, customers and blocked slots, found: "Open schedule" link 20 px; pricing band remove ✕ 11 × 20 px, "+ Add time band" 20 px, checkboxes/radios 13 × 13 px; small `size="sm"` buttons 36–40 px; gallery move/delete buttons 22 px, file input 36 px; holiday/blocked "Remove" 26 px; pagination and outbox filter links 30 px; outbox Retry 26 px; customer search 40 px.
- **Fix:** all at least 44 px on phones (the `sm` button size gets `min-h-11` below `md`); desktop unchanged. CI (Linux fonts) then caught the pricing editor's price boxes at 34 px wide on a phone — Windows fonts had made them just wide enough locally; the bands are now a grid that wraps on phones (From/To, then price + remove) with a 5rem minimum price box.
- **Tests:** `tests/e2e/admin-panels.spec.ts` (one test visits all nine pages on mobile with soft assertions).

### SEC-64 — gitleaks CI job failed on test fixtures · **Low** · Fixed (reviewed allowlist)
- **Finding:** gitleaks 8.24.3 (the CI version, downloaded locally from the official release and checked against its published SHA-256) scanned all 8 commits and reported 9 `generic-api-key` findings, all test values:
  - `Temp-Pass-12345` × 7 (`tests/security/http.spec.ts`, `tests/security/followup.test.ts`) and `Floodlit-Turf-2026` × 1 (`tests/security/hardening-p2.test.ts`): passwords of throwaway admin accounts that tests create on the isolated e2e server or in-memory test databases;
  - `e2e-cron-secret-0123456789` × 1 (`scripts/e2e-server.mjs`): the cron secret of the local Playwright server on port 3100.
  None is used by any real deployment, so nothing needs rotating.
- **Fix:** `.gitleaks.toml` keeps the default rules and adds two allowlists on the `generic-api-key` rule, each requiring the exact value **and** the exact file (`condition = "AND"`), with a reason per entry.
- **Verified:** full-history scan → "no leaks found" (exit 0). Negative control: a fake API key placed in `tests/security/http.spec.ts` is still reported, and the allowlisted test password is still reported when it appears in any other file.

**Also:** `memoryRateLimit()` (dead code) removed; `npm run release:check` added and documented as required before every deploy.

**Tests (after the hardening round, 19 Nov 2026):** Vitest 165 tests — 154 pass + 11 real-Postgres-only skipped on PGlite, **165/165 on real Postgres 17**; race + deploy-migrate suite 11/11; Playwright **37 pass**, 17 skipped (desktop-only tests on the mobile project). Typecheck clean.

### Public-repository round (SEC-65 → SEC-69)

### SEC-65 — Unknown /api paths had no CSP; no Cross-Origin-Resource-Policy · **Low** · Fixed
- **Proof:** ZAP (run 44472885636) — `GET /api` returned an HTML 404 without a CSP (`proxy.ts` covers pages only), and pages/robots/sitemap had no CORP.
- **Fix:** `next.config.ts` sends `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` on `/api` and `/api/*` (except `/api/files`, which keeps its own image CSP) and `Cross-Origin-Resource-Policy: same-origin` on every response.
- **Tests:** `http.spec.ts › SEC-65`.

### SEC-66 — Public repository hygiene · **Low** · Fixed
- **Findings:** `.env.production` (and any other `.env.*` except `.env.local`) was not git-ignored; the seed's 15 demo customers used realistic Indian mobile numbers; docs and CLI help used a realistic example number and `venue.in` e-mail addresses. None was known to be a real person's, but in a public repo nothing should look real.
- **Fix:** `.gitignore` ignores `.env*` except `.env.example`. Seeded customers use the placeholder series 90000 000xx; docs/CLI examples use `+91XXXXXXXXXX` and `example.com`. `tests/unit/placeholders.test.ts` fails if any number outside `tests/` is not from the 90000 series or any e-mail uses a non-reserved domain (with a self-check that it catches the removed values). Numbers inside `tests/` are synthetic fixtures that only ever reach mock providers. **Not rewritten:** git history still contains the old seed numbers (rewriting a public `main` would break every clone; they were never real customer data).
- **Also for a public repo:** `LICENSE` (all rights reserved), `SECURITY.md` (private reporting), `.github/dependabot.yml` (npm + Actions weekly), every workflow action pinned to a full commit SHA, the semgrep container pinned by digest, the gitleaks download verified by SHA-256, `timeout-minutes` on every job, `persist-credentials: false` on every checkout, top-level `permissions: contents: read`, no `pull_request_target`; `migrate-production` runs only from `main` with a typed confirmation and the `production` environment.
- **Still to switch on in the repository settings (needs the owner):** secret scanning + push protection, Dependabot alerts + security updates, private vulnerability reporting, branch protection on `main`, fork-PR approval, read-only default `GITHUB_TOKEN`, the `production` environment with a required reviewer.

### SEC-67 — A late slot-grid answer could replace the grid for a newer court or date · **Low** · Fixed
- **Found by:** the Playwright test `booking.spec.ts › slot that is already held shows as booked to others` failed intermittently in CI (run #5) and passed on retry. The cause was a product bug, not the test.
- **Root cause:** the booking form and the admin walk-in form fetched `/api/availability` (`/api/admin/availability`) on every court/date change, every 30-second refresh and before submit, and drew **whichever answer arrived last**. A slow answer for the previous date or court could replace the grid for the one now selected. The customer then saw (and could tap) times and prices from another day. The server still refused a taken slot and SEC-61 still caught a price difference, so no wrong booking or charge was possible. But the customer could get a confusing "someone just booked that time" for a slot that had never looked free on the right day.
- **Fix:** both availability endpoints now return the `courtId` and IST `date` they built the grid for. `lib/availability-client.ts` draws an answer only if it is for the court + date selected now: the server's values first, falling back to what the request asked for. A new request aborts the older one (AbortController). The grid is stored with its court + date and drawn only while that is still the selection, so a court/date change shows the loading placeholder until the matching grid arrives. An aborted request with nothing newer in flight starts a fresh load, so the grid can never stay stuck on loading. "Someone just booked that time" is shown only for a real `SLOT_TAKEN` from the server. A refresh that finds the chosen time gone says "That time is no longer free". The admin schedule and the home-page strip are server-rendered from the URL, so they had no such race; a test confirms quick day changes on the schedule.
- **Tests:** `tests/unit/availability-client.test.ts` (5); `tests/e2e/stale-grid.spec.ts` on desktop + mobile (slow first load vs a date picked meanwhile, court switch mid-load, a 30-second refresh answer arriving after a date change, an aborted load never leaves the skeleton); `admin-panels.spec.ts › SEC-67` (walk-in grid with a held first answer; schedule quick day changes); `http.spec.ts › SEC-67` (both endpoints echo `courtId` and `date`). The formerly flaky test passed **20/20 runs on desktop and 20/20 on mobile** (`--repeat-each=20`, no retries). Desktop and mobile ran as separate invocations: one test server allows 30 code sends per hour per network (SEC-36), so a single 40-run invocation hits that limit by design. The test now spreads repeats over 8 days so a shared test database never fills one day (a full day correctly shows "No free time" instead of the grid).

### SEC-68 — Images were allowed from any Supabase project · **Low** · Fixed
- **Found by:** ZAP 10055 "CSP: Wildcard Directive" (CI run 48975001130).
- **Problem:** the CSP's `img-src` and the Next.js image optimiser both allowed `https://*.supabase.co`. Anyone can create a Supabase project, so (1) if markup were ever injected, an image URL could carry data to an attacker's project, and (2) strangers could run their own images through our optimiser at our cost. No injection is known; this is defence in depth.
- **Fix:** `lib/image-hosts.ts` allows only the exact https host of `SUPABASE_URL`, or none when it is empty; `proxy.ts` (CSP) and `next.config.ts` (optimiser) both use it. `SUPABASE_URL` must also be set at **build** time.
- **Tests:** `tests/unit/image-hosts.test.ts` (3); `http.spec.ts › SEC-21` (no `*` anywhere in the CSP). Checked by hand on a local build: the optimiser answers 400 for another project's image.

### SEC-69 — The refund message vanished right after a customer cancelled · **Low** · Fixed
- **Found by:** `booking.spec.ts › cancel with refund` failed once in CI, on a Dependabot pull request that only changed a CI upload step. The cause was a product bug, not the test.
- **Root cause:** the cancel box showed "₹300 will be refunded" and then refreshed the page. The booking was now cancelled, so the page no longer drew that box, and the message went with it. It could flash by too quickly to read. If the refund had failed, the box said "check this page for the refund status", but the page showed only "Cancelled by customer". No money was affected: failed refunds are still recorded and retried (SEC-45).
- **Fix:** `components/booking/refund-status.tsx` draws the refund from the booking itself (`refundAmount`, `refundPendingAmount`), so it stays after the refresh and on every later visit, for sent, pending and partly sent refunds. It sits at the top of the booking card and the page scrolls there after a cancel, so a phone's sticky header can't cover it.
- **Tests:** `tests/unit/refund-status.test.ts` (3); `booking.spec.ts › cancel with refund` checks the message after the refresh and again after a reload.
- **Also corrected:** the SEC-20 photo test never wrote GPS data (it used a key `sharp` ignored, and newer versions refuse). It now embeds a location, proves it is in the original photo, then proves it is gone from ours. The product was right.

### SEC-28 — Dev dependency advisory (picomatch ReDoS via vitest) · **Low** · Fixed (resolved upstream)
- Earlier: 5 high advisories in `picomatch` inside the test runner. Re-checked 18 Nov 2026: `npm audit` and `npm audit --omit=dev` both report **0 vulnerabilities**. CI now fails on any high advisory in production dependencies.

### SEC-29 — Attacker can temporarily lock an admin out by failing logins · **Low** · Fixed (16 Dec 2026)
- **Was:** the per-account limit (5 per 15 min) that stops password guessing could be triggered by anyone who knew the email, locking the owner out everywhere.
- **Fix:** `checkLoginLimits()` (`lib/auth/admin-core.ts`) counts the 5 per 15 min per **email + network**, adds a 30 per hour per-email cap across all networks against spread-out guessing, and lets a device the admin already trusts (valid 2FA trust cookie) skip that cap. The phone-code step is unchanged, so a correct password alone still never signs anyone in.
- **Tests:** `followup.test.ts › SEC-29` (failing from another network leaves the owner's network working; 30 spread-out tries hit the cap; a trusted device still gets in).

### Accepted / informational
- **SEC-30 (Info):** CSP keeps `style-src 'unsafe-inline'` (React style attributes). Scripts are nonce-locked, so this can't run code.
- **SEC-31 (Info):** anyone holding a booking code can request an OTP *to that booking's phone* (for cancelling). It reveals nothing new and is bounded by the per-number and daily caps.
- **SEC-24 (Info):** cron endpoints are open **only in dev** when `CRON_SECRET` is unset. In production the secret is enforced, and the startup check requires it.
- **SEC-32 (Info · Needs owner action, only if using Supabase):** the app connects with the database role (`DATABASE_URL`) and never ships an anon key. If you use Supabase, still **enable Row Level Security on every table with no policies**, so the public anon key can't read anything through Supabase's auto-generated API.

---

## 4. Checks that passed (no change needed)

- **Double booking:** the Postgres exclusion constraint `no_overlap` is present in the migrated DB. 50 parallel bookings for one slot gave exactly 1 success; overlapping 6–8 and 7–9 gave one rejected. (`abuse.test.ts › SEC-04`)
- **Walk-in clash:** a walk-in on a held or confirmed slot is rejected by the same constraint.
- **Booking rules on the server:** past times, outside opening hours, blocked slots, beyond max-days-ahead, non-consecutive slots, zero duration and inactive courts are all rejected.
- **Timezone:** midnight-IST and UTC date-change cases are covered by `tests/unit/slots.test.ts`.
- **Idempotency:** double submit with the same key gives one booking.
- **Price/status tampering:** `status`, `totalAmount`, `advanceAmount`, `source`, `discountAmount` and `role` are ignored (`http.spec.ts › SEC-26`).
- **Booking without OTP:** 401 (`SEC-26`).
- **Token binding:** phone A's token can't cancel or list phone B's bookings (`SEC-27`).
- **Phone token:** httpOnly, `SameSite=Lax`, `Secure` in production, 30 min, HMAC-signed and tamper-proof (`tests/unit/security.test.ts`).
- **Fake payment verify:** made-up order, payment and signature → 400; constant-time HMAC compare (`SEC-25`).
- **Webhook forgery:** no or wrong signature → 400, signature checked on the **raw** body. Replay and duplicate events → one confirmation, one Payment row, one WhatsApp message. An amount mismatch is not confirmed and is audit-logged. A late payment after hold expiry with the slot taken is auto-refunded (`tests/integration`).
- **Order reuse:** each Payment row is bound to one booking by order id; an already-paid order is a no-op.
- **Refund abuse:** two parallel cancels → one cancellation, one refund, one message. The 2-hour cutoff and "no online cancel after start" are enforced on the server (`abuse.test.ts › SEC-23`).
- **SQL injection:** every query is parameterised (Drizzle / `sql` tag). The only string-built SQL is the migration runner's file name from disk.
- **XSS:** React escapes all output. The only `dangerouslySetInnerHTML` uses are JSON-LD (escaped `<`) and the QR SVG generated from the server-made booking code.
- **Open redirect:** no `next` / `returnUrl` parameters exist.
- **SSRF:** no server fetch of user-supplied URLs.
- **Mass assignment (admin):** settings, courts, gallery and customer PATCH use explicit Zod schemas.
- **CSRF:** every admin write needs the double-submit token **and** a same-origin `Origin`. Public writes rely on SameSite=Lax cookies.
- **CORS:** no `Access-Control-Allow-Origin` is sent, so browsers block cross-origin reads.
- **Sessions:** a random 256-bit token (only its SHA-256 is stored), httpOnly, a new one issued at every login, deleted on logout, 12 h expiry.
- **Enumeration:** login says "Incorrect email or password" in both cases, and OTP send doesn't reveal whether a number has bookings or is blocked.
- **Errors:** unexpected errors return a generic message; no stack traces, SQL or paths in production.
- **Audit log:** there is no UI or API to edit or delete entries.
- **Secrets:** `.env*` is git-ignored, `.env.example` has placeholders only, and the git history holds no real secrets (only the documented local Docker example `postgres:postgres@localhost`). The production client bundle contains no secret names or values and no source maps.
- **Messaging:** messages go only to opted-in numbers (OTP excepted, since it is user-requested). Booking messages only reach a number after it passed OTP. Failed sends never fail a booking and are retried at most 3 times.

---

## 5. Go-live checklist

- [ ] `NODE_ENV=production`, **`DEMO_MODE=false`** (removes the demo banner, disables the mock OTP and mock payment)
- [ ] `APP_SECRET` (32+ random chars), `CRON_SECRET` (16+), `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL=https://…`
- [ ] **Demo admins removed** (`owner@demo.com`, `staff@demo.com`) or their passwords changed. The server won't start otherwise.
- [ ] Razorpay **live** keys + **webhook secret**; webhook URL `https://<domain>/api/webhooks/razorpay` with `payment.captured`, `payment.failed`, `order.paid`
- [ ] `OTP_PROVIDER=whatsapp` (or `sms`) and WhatsApp templates **approved**, including the new `admin_alert` (Utility, one variable `{{1}}`)
- [ ] **Turnstile keys** set — **required** (the server refuses to start without them); `TURNSTILE_HOSTNAMES` = the live domain
- [ ] **Owner phone** set (login codes and password resets go there — startup check)
- [ ] **Admin 2FA on** (`ADMIN_2FA_REQUIRED` unset or `true`; the server warns if it is off)
- [ ] **Every admin has saved their recovery codes** (My account shows how many are left); the owner's alert number is set so recovery-code use is reported
- [ ] **Split OTP caps** reviewed (new 200 / returning 300 per day) and **per-IP limits** reviewed (OTP send 30/h, verify 60/h, booking 60/h, cancel 30/h)
- [ ] **Cancellation & refund settings** confirmed by the owner (they drive every page and message)
- [ ] **CI green** on the release commit (`.github/workflows/security.yml`)
- [ ] **Staging smoke test** done and signed off (`scripts/staging-smoke.md`)
- [ ] Owner alert number set in Admin → Settings. Review the spam-protection limits: upcoming bookings per number, bookings per day, no-show block.
- [ ] Supabase (if used): RLS on for every table; gallery bucket public-read only
- [ ] Database backups on (e.g. Supabase PITR)
- [ ] Monitoring: alerts on 5xx, on `payment.amount_mismatch` / `booking.refund_failed` audit entries, and on failed messages in the outbox
- [ ] Re-run `npm run test`, `npm run test:concurrency`, `npm run test:e2e`, `npm audit` before each release (CI does this)

---

## 6. What could not be tested, and why

- **gitleaks, semgrep, OWASP ZAP:** run in CI (`.github/workflows/security.yml`, see §7) on every push and pull request. Recorded result: all 14 checks (gitleaks full history, semgrep, npm audit, ZAP baseline, Vitest, real Postgres 17, Playwright; each on push and on pull request) passed on every pull request from #19 to #22 (Dec 2026). Warning-level findings were reviewed on 12 Dec 2026 ("CI findings reviewed").
- **k6 load test:** not run. The race behaviour it would check is covered by `npm run test:concurrency` on real Postgres.
- **Real Razorpay, WhatsApp Cloud API, MSG91, Turnstile and Supabase:** not used (no accounts; rules of engagement). Their adapters follow each provider's documented signature and auth scheme; the Razorpay HMAC formats are unit-tested against the documented algorithm.
- **Vercel's header behaviour** (`x-real-ip` / `x-vercel-forwarded-for` overwritten by the platform) is documented by Vercel but could not be observed locally.
- **Race behaviour on real Postgres:** now tested (SEC-33) on an embedded Postgres 17 with 25 parallel connections, and in CI against a `postgres:17` container. **Not yet run against the Supabase staging database** — do it once with `TEST_DATABASE_URL` + `TEST_DB_ALLOWED_HOSTS` (see README).
- **Pending-approval booking mode:** not implemented in this product (bookings are confirmed by payment), so not applicable.
- **Admin login codes and password-reset codes on real WhatsApp/SMS:** only the mock provider was used. Delivery, the SMS fallback and the masked phone shown on screen need checking on staging (smoke test §6).
- **Turnstile on a real domain:** the hostname/action check is unit-tested against Cloudflare's documented response; it hasn't been tried with real keys.
- **Staging smoke test:** written (`scripts/staging-smoke.md` + read-only `scripts/staging-smoke.mjs`) but **not run**, as instructed.
- **Recovery codes in real life:** whether admins actually store them safely can't be tested; the go-live checklist asks the owner to check. Codes are 10 characters (~49.5 bits) and need the password first, so they are not rate limited beyond the 5 tries per login and 30 per IP per 15 minutes.
- **Tap targets:** checked automatically at one phone size (Pixel 7, 412 px wide) on the four admin pages named in the request. Other admin pages (pricing, courts, gallery, team, audit log) were not part of this pass.
- **Upstash limiter store:** code path written; only the Postgres store was tested (no Upstash account).

---

## CI warnings reviewed (19 Nov 2026)

Source: artifacts of the last green run before this review (run 44472885636, `security-hardening` @ c535209), downloaded and read in full.

### Two gaps in the CI setup itself

| Finding | Verdict | Action |
|---|---|---|
| **Semgrep collected no warnings at all.** CI ran `--severity ERROR`, so only the 206 ERROR-level rules ran and the SARIF had 0 results. "No warnings" meant "warnings were never looked for". | Real (CI gap) | The job now scans at **every** severity into `semgrep.sarif` and fails only on ERROR-level results (a small Python step). Warnings from the next run are reviewed below. |
| Semgrep could not parse `app/(site)/privacy/page.tsx` (a bare `&` in JSX text), so that file was **never scanned**. | Real (coverage gap) | Escaped as `&amp;`. |
| **ZAP could never fail the build.** `zaproxy/action-baseline` defaults to `fail_action: false`; the run reported 10038 "CSP header not set", which `.zap/rules.tsv` marks FAIL, and still passed. | Real (CI gap) | `fail_action: true` with `-I` (warnings are reported, FAIL rules fail the job). |

### ZAP alerts (target: the local e2e build on :3100)

| ID | Alert | Where | Verdict | Action |
|---|---|---|---|---|
| 10038 | CSP header not set (Medium) | `GET /api` (HTML 404) | **Real, low** — `proxy.ts` adds the nonce CSP to pages only, so an unknown `/api` path rendered an HTML 404 without one | Fixed (SEC-65): `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` on `/api` and `/api/*` (except `/api/files`, which has its own image CSP). Test: `http.spec.ts › SEC-65` |
| 90004 | Cross-Origin-Resource-Policy missing (Low) | `/`, `/robots.txt`, `/sitemap.xml` | **Real, low** | Fixed (SEC-65): `Cross-Origin-Resource-Policy: same-origin` on every response (link-preview crawlers fetch server-side, which CORP doesn't affect). Test: `http.spec.ts › SEC-65` |
| 90004 | Cross-Origin-Embedder-Policy missing (Low) | pages | False positive for this site | Deliberately unset: `require-corp` would break Razorpay Checkout, Turnstile and the Google Maps embed. `.zap/rules.tsv` 90004 → WARN with this reason |
| 90004 | Cross-Origin-Opener-Policy "invalid" (Low) | pages | False positive | `same-origin-allow-popups` is intentional for the Razorpay popup (same 90004 rule → WARN) |
| 10055 | CSP: style-src 'unsafe-inline' (Medium) | all pages | Accepted risk (SEC-30) | Already WARN; scripts are nonce-locked |
| 10044 | Big redirect (Low) | `GET /admin` | False positive | Checked: an anonymous `/admin` is a 307 to `/admin/login` whose 20 KB body is the public page shell + Next.js `NEXT_REDIRECT` marker, no admin data. → WARN (kept visible, so a future redirect that does leak is seen) |
| 10094 | Base64 disclosure (Info) | every page | False positive | The match is the per-request CSP nonce. → IGNORE |
| 10019 | Content-Type missing (Info) | `GET /booking/` | False positive | A 308 trailing-slash redirect with no body. → IGNORE |
| 120000 | Information in sessionStorage (Info) | `/`, `/book` | Accepted | `bba-booking-form` holds the customer's own unfinished form (name, phone, slot, hold) in their own tab; no tokens (session cookies are httpOnly); cleared when the tab closes. → WARN |
| 90005 | Sec-Fetch-* headers missing (Info) | pages | False positive | These are request headers; the alert is about ZAP's own client. → IGNORE |
| 10109 | Modern web application (Info) | `/admin` | Informational | Already IGNORE |
| 10049 | Storable / non-storable content (Info) | many | Expected | Dynamic pages send `no-store`, static assets are immutable. Already IGNORE |

Every override is one rule ID with its own reason in `.zap/rules.tsv`; nothing is ignored globally.

### Semgrep WARNING/INFO findings

See the next table: run 48975001130 is the first that scans at every severity.

## CI findings reviewed (12 Dec 2026)

Source: run 48975001130 (`security-hardening` @ 1df40ee), all 7 jobs green. Semgrep: the SARIF, read in full (598 rules, **2** findings). ZAP: the job log, which lists every alert (0 FAIL, 4 WARN, 5 IGNORE, 62 PASS).

| Tool | Rule | Location | Verdict | Action | SEC |
|---|---|---|---|---|---|
| Semgrep | `dependabot-missing-cooldown` (warning) ×2 | `.github/dependabot.yml` npm and github-actions | Real, low | Fixed: 7-day cooldown on both, so a malicious new release is usually pulled before it is proposed. Security updates aren't delayed | SEC-66 |
| ZAP | 10055 CSP wildcard | all pages | **Real, low** | Fixed: only the host of `SUPABASE_URL`. The rule stays at WARN for the accepted `style-src 'unsafe-inline'` (SEC-30) | SEC-68 |
| ZAP | 10031 user-controllable attribute (potential XSS) | `/book?court=…&date=…&sport=…&time=…` | False positive | Probed every parameter: nothing runs and no element or attribute is created; input appears only inside Next.js's escaped script string. WARN + regression test | SEC-68 |
| ZAP | 10044 big redirect | `/admin` | False positive | Public page shell, no admin data (checked earlier). WARN | – |
| ZAP | 90004 COEP missing | pages | Accepted | `require-corp` would break Razorpay, Turnstile and the map. WARN | SEC-65 |
| ZAP | 10038 CSP missing | `/api` | Was real | **Now passes**, confirming the fix | SEC-65 |
| ZAP | 10019, 10049, 10094, 10109, 90005 | various | Informational / false positive | IGNORE, each with its reason in `.zap/rules.tsv` | – |

No `nosemgrep` comments and no rule disabled for the whole repository. GitHub also warns that the pinned actions target Node 20 and run on Node 24; they work, and Dependabot will propose newer versions.

## 7. CI pipeline (`.github/workflows/security.yml`)

| Job | What it does | Fails the build when | Local result |
|---|---|---|---|
| unit | `npm ci`, typecheck, `npm test` (PGlite) | any test fails | 154 passed, 11 skipped |
| concurrency | `postgres:17` service; `npm run test:concurrency` and `npm run test:realdb` | any test fails | 11/11 and 165/165 (embedded Postgres 17) |
| e2e | Playwright desktop + mobile, incl. HTTP security specs | any test fails | 52 passed, 20 skipped (desktop-only) |
| secrets | gitleaks over the full history (`fetch-depth: 0`), config `.gitleaks.toml` | any leak found | not run locally; regex scan: 0 hits |
| sast | semgrep `p/nextjs p/typescript p/secrets p/owasp-top-ten`, every severity into the SARIF | any ERROR-level result | not run locally |
| audit | `npm audit --omit=dev --audit-level=high` | high/critical advisory | 0 vulnerabilities |
| zap | ZAP baseline against a local build, rules in `.zap/rules.tsv` (`fail_action: true`, `-I`) | a FAIL-level rule fires (warnings only reported) | not run locally |

All jobs use mock providers and throwaway databases; no secrets are needed. Reports are uploaded as build artifacts. `.zap/rules.tsv` ignores only informational rules (timestamps, comments in minified bundles) and keeps the `style-src 'unsafe-inline'` finding as a warning (accepted, SEC-30).

**Latest: all 7 jobs pass on `security-hardening` @ 36679c8** (unit, real Postgres, Playwright desktop + mobile, gitleaks, semgrep, npm audit, ZAP).

**CI results (GitHub Actions, 19 Nov 2026)** — runs on `main` @ 28f1efd and `security-hardening` @ 769a45a (P1) and 4647baa (P2):

| Job | Result | Notes |
|---|---|---|
| unit, concurrency, e2e | ✅ pass on all three | |
| semgrep (`p/nextjs p/typescript p/secrets p/owasp-top-ten`, fail on ERROR) | ✅ pass | No ERROR-level findings. WARNING/INFO findings, if any, are only in the `semgrep` artifact (needs a GitHub login to download) — not reviewed. |
| npm audit (production, high+) | ✅ pass | 0 vulnerabilities |
| ZAP baseline | ✅ pass | No FAIL-level rule fired. WARN-level alerts are only in the `zap-report` artifact — not reviewed. |
| **gitleaks (full history)** | ❌ failed on those three runs → ✅ fixed | 9 findings, all test fixtures (SEC-64). Reviewed and allowlisted by exact value + file in `.gitleaks.toml`; a local full-history scan with the CI version is clean. |
