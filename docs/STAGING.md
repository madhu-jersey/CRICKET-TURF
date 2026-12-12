# Staging environment

How the staging copy of Boundary Box Arena is set up, step by step. **No secret values are written
here** — only names, where they live, and the commands. Hostnames are placeholders (`<staging-host>`)
because this repository is public.

Status legend: ✅ done · ⏳ waiting for the owner · ⬜ not started

## 1. Accounts and where things live

| Service | Purpose | Account / project | Status |
|---|---|---|---|
| Supabase | Staging Postgres (Mumbai, `ap-south-1`), separate from production | project `bba-staging` | ⏳ |
| Supabase (tests) | A **second** database or schema for race tests — never the one the staging app uses | `bba-staging-tests` (or schema `race_tests`) | ⏳ |
| Vercel | Staging deployment of `main` | project `bba-staging` (or Preview environment) | ⏳ |
| Razorpay | Test mode keys + test webhook | owner's Razorpay account, **Test mode** | ⏳ |
| Cloudflare Turnstile | Widget for the staging hostname | site `bba-staging` | ⏳ |
| WhatsApp / SMS | Test sender (Meta test number or BSP sandbox); MSG91 if used | owner's provider accounts | ⏳ |
| Sentry (optional) | Error tracking | project `bba-staging` | ⏳ |
| Scheduler | Crons (if Vercel plan can't run them) | cron-job.org or Supabase `pg_cron` | ⏳ |
| UptimeRobot | `/api/health` monitor | owner's account | ⏳ |

## 2. Database

1. Supabase → New project → region **Mumbai (ap-south-1)**. Keep the database password in a password manager.
2. Two connection strings (Project Settings → Database):
   - **Pooled, transaction mode** (port 6543) → the app's `DATABASE_URL` (the client already uses `prepare: false`).
   - **Direct** (port 5432) → migrations and admin tools.
3. Migrations (direct connection), from a machine with the repo:
   ```powershell
   $env:DATABASE_URL = "<staging direct URL>"; npm run deploy:migrate
   ```
   Then check `select name, "appliedAt" from "_migrations" order by name;` lists `0001_init.sql` … `0010_noshow_reset_autocomplete.sql`.
4. Row Level Security on every table, no policies (SEC-32): run `scripts/supabase-rls.sql` in the SQL editor (or `psql`), then prove the anon key can read nothing (§6).
5. Gallery: if `STORAGE_PROVIDER=supabase`, bucket `gallery` — public **read** only; no public insert/update/delete/list.
6. Owner account (direct connection; **never** `db:seed` on staging):
   ```powershell
   npm run admin:create -- --email <owner email> --name "<owner name>" --phone +91XXXXXXXXXX
   npm run admin:remove-demo
   ```

## 3. Vercel environment (staging)

| Variable | Value source | Notes |
|---|---|---|
| `NODE_ENV` | Vercel | production build |
| `DEMO_MODE` | `false` | turns on every startup check |
| `APP_SECRET` | new random, 32+ chars | **never reuse in production** |
| `CRON_SECRET` | new random, 16+ chars | used by the scheduler's `Authorization: Bearer` header |
| `DATABASE_URL` | staging **pooled** URL | |
| `NEXT_PUBLIC_SITE_URL` | `https://<staging-host>` | |
| `PAYMENT_PROVIDER` | `razorpay` | |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay **test** keys | `rzp_test_…` |
| `RAZORPAY_WEBHOOK_SECRET` | the test webhook's secret | webhook URL `https://<staging-host>/api/webhooks/razorpay`, events `payment.captured`, `payment.failed`, `order.paid` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Turnstile widget for `<staging-host>` | |
| `TURNSTILE_HOSTNAMES` | `<staging-host>` | |
| `OTP_PROVIDER` | `whatsapp` or `sms` | |
| `MESSAGING_PROVIDER` + keys | test number / sandbox | |
| `MSG91_AUTH_KEY` / `MSG91_OTP_TEMPLATE_ID` | if SMS is used or as fallback | |
| `SENTRY_DSN` | if available | |
| `STORAGE_PROVIDER` (+ Supabase keys) | `supabase` recommended | |

Generate secrets locally, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

## 4. Crons

Vercel Hobby can't run the per-minute schedule. Use cron-job.org (or Supabase `pg_cron` + `pg_net`) as in the README: `GET https://<staging-host>/api/cron/send-reminders` every 15 minutes (and optionally `/api/cron/expire-holds`), header `Authorization: Bearer <CRON_SECRET>`.

## 5. Health and monitoring

- `GET https://<staging-host>/api/health` → `ok` (200).
- UptimeRobot HTTP(s) monitor on that URL, 5-minute interval.

## 6. Checks and results

| Check | How | Result | Evidence |
|---|---|---|---|
| Startup checks pass (deploy starts) | Vercel deployment log | ⬜ | |
| `/api/health` 200 | curl | ⬜ | |
| `_migrations` lists 0001–0010 | SQL | ⬜ | |
| RLS: anon key reads nothing | `curl -H "apikey: <anon>" https://<project>.supabase.co/rest/v1/Booking` → empty / 401 | ⬜ | |
| Race tests through the pooler | `npm run test:concurrency`, `npm run test:realdb` (`TEST_DATABASE_URL` = tests DB, pooled) | ⬜ | |
| Race tests through the direct connection | same, direct URL | ⬜ | |
| Read-only smoke script | `$env:STAGING_URL="https://<staging-host>"; node scripts/staging-smoke.mjs` | ⬜ | |
| Customer flow (test card/UPI) → confirmed → WhatsApp | manual | ⬜ | |
| Cancel with refund (fresh OTP) → Razorpay test refund → message | manual | ⬜ | |
| Payment failure → retry; hold expiry frees the slot | manual | ⬜ | |
| Admin: 2FA, recovery codes, walk-in, block, price change, no-show, audit log | manual | ⬜ | |
| Owner alerts: new booking, OTP cap (lowered then restored), failed refund | manual | ⬜ | |
| Client IP seen by the limiter on Vercel (masked IP in audit log) | manual | ⬜ | |
| Turnstile blocks a request without a token | curl | ⬜ | |
| One live ₹1 payment + refund (after KYC, then back to test keys) | manual, owner | ⬜ | |
