# Handover: Boundary Box Arena

For the team taking over the site to add **Razorpay** payments and **WhatsApp** messages.
Everything else is built, tested and running. These are the steps left before real customers use it.

## Where things run

| Part | Where | Notes |
| --- | --- | --- |
| Website + staff/owner dashboard | Cloudflare Workers (`boundary-box-arena`), built with OpenNext | `wrangler.jsonc`, `open-next.config.ts`, `cloudflare/worker.ts` |
| Database | Supabase Postgres, Mumbai region | All tables created, Row Level Security on every table, no sample data |
| Database connection | Cloudflare Hyperdrive (binding `HYPERDRIVE`) | Direct to the database (not Supabase's pooler), **query caching off**, login `bba_app` (rows only). Each request gets its own client (`db/client.ts`) |
| Images | Cloudflare Images (binding `IMAGES`) | Resizes `next/image` and cleans gallery uploads (replaces `sharp` on Workers) |
| Timed jobs | Worker cron triggers | Every minute: release unpaid holds. Every 15 min: reminders and retries |
| Placement | `"placement": { "region": "aws:ap-south-1" }` | Runs next to the database. Without it, Indian visitors were served from Paris and pages took 3–5 s |

The site currently runs in **pre-launch mode** (`DEMO_MODE=true`):
- the "Demo" banner is shown;
- checkout uses the **mock** payment ("Simulate success") and OTP codes appear on screen;
- dashboard login is password only (two-step login turns on by itself when `DEMO_MODE=false`).

> Anything booked in pre-launch mode is test data in the real database. Clear it before launch (see step 5).

## Local development

```bash
npm install
npm run dev            # Next.js dev server with the embedded demo database (PGlite) — no setup
npm test               # unit + integration tests
npx playwright test    # browser tests
```

Run it on the real Workers runtime locally:

```bash
# Needs a local Postgres (e.g. Docker) with migrations applied: DATABASE_URL=… npm run deploy:migrate && npm run db:seed
npm run cf:build       # on Windows without Developer Mode: npm run cf:build:windows
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgres://… npx wrangler dev
```

Local secrets for `wrangler dev` go in `.dev.vars` (git-ignored): `APP_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`.

## Deploying

```bash
npx wrangler login
NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN npm run cf:deploy
```

- `NEXT_PUBLIC_*` values are baked in at **build** time. Rebuild after changing them (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`).
- Secrets: `npx wrangler secret put NAME`. Plain settings: `vars` in `wrangler.jsonc`.
- **Database changes:** add a new `db/migrations/00NN_name.sql`, add its name to `db/migration-list.ts`, then run
  `DATABASE_URL=<Supabase owner connection string> npm run deploy:migrate` **before** deploying.
  The site refuses to start if a migration is missing.
- The Worker connects with a limited database login (read/write rows only). Use the Supabase owner (`postgres`) login for migrations.
- A new empty database also needs the venue rows (sports, courts, hours, starting prices, business details):
  `DATABASE_URL=… npm run venue:setup` (does nothing if already set up; never adds demo data).
  **Never run `db:seed` on the live database.** It adds demo logins and fake bookings.
- The account is on the Cloudflare **Workers Free** plan (expected traffic: at most ~10 people at once).
  - Pages use about 50–500 ms CPU and a login about 300 ms (bcrypt), well over the free plan's 10 ms per request.
  - Cloudflare tolerated this in testing, but it can stop a request at any time; the visitor then sees an "error 1102" page.
  - Upgrade to **Workers Paid** ($5/month: 30 s CPU, 10 M requests) if staff or customers report error 1102, or if the Worker's logs show "exceeded CPU".
  - Upgrading takes a couple of minutes and the site keeps running.

## Going live, step by step

### 1. Razorpay
1. In Razorpay create **test** API keys (Settings → API Keys).
2. Set the secrets:
   ```bash
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
   ```
3. Add a webhook to `https://YOUR_DOMAIN/api/webhooks/razorpay` with events `payment.captured`, `payment.failed` and `order.paid`. Its secret is `RAZORPAY_WEBHOOK_SECRET`.
4. Set `"PAYMENT_PROVIDER": "razorpay"` in `wrangler.jsonc` and deploy. Test with Razorpay test cards or UPI.
5. After KYC, swap in the live keys and the live webhook secret.

The integration is already written: `lib/providers/payment.ts`, `app/api/payments/*` and `app/api/webhooks/razorpay`.
Refunds, retries and duplicate webhooks are covered by tests in `tests/`.

### 2. WhatsApp
Pick **Meta Cloud API** or a **BSP** (Interakt / AiSensy / Gupshup).

1. Get these templates approved, with these exact names:
   - `otp_code`: Authentication category, with a copy-code button.
   - Utility category: `booking_confirmed`, `booking_reminder`, `booking_cancelled`, `payment_failed_hold_expiring`, `admin_new_booking`, `admin_alert`.
   - Body variables `{{1}}…{{n}}` follow the order in `lib/messaging/templates.ts`.
2. Meta:
   - `npx wrangler secret put META_WA_TOKEN` and `npx wrangler secret put META_WA_PHONE_NUMBER_ID`.
   - Set `"MESSAGING_PROVIDER": "meta"`.
3. BSP:
   - `BSP_API_URL` and `BSP_API_KEY` as secrets.
   - Set `"MESSAGING_PROVIDER": "bsp"`.
   - If your BSP's request shape differs, adjust `GenericBspProvider.buildBody` in `lib/providers/messaging.ts`.
4. Set `"OTP_PROVIDER": "whatsapp"`. To use SMS instead, set `sms` plus `MSG91_AUTH_KEY` and `MSG91_OTP_TEMPLATE_ID`.
5. Owner alerts go to the **owner alert phone** in Admin → Settings → Business.

### 3. Bot check (Cloudflare Turnstile)
The "send code" button needs Turnstile on a live site:
1. Create a widget for your domain in the Cloudflare dashboard (Turnstile).
2. `npx wrangler secret put TURNSTILE_SECRET_KEY`.
3. Rebuild with `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<site key>`.
4. Set `TURNSTILE_HOSTNAMES` if the site has more than one hostname.

### 4. Custom domain
1. Add the domain to Cloudflare.
2. In `wrangler.jsonc` add:
   ```jsonc
   "routes": [{ "pattern": "YOUR_DOMAIN", "custom_domain": true }]
   ```
3. Rebuild with `NEXT_PUBLIC_SITE_URL=https://YOUR_DOMAIN` and deploy.

### 5. Switch off pre-launch mode
1. Remove test data made during pre-launch. In the Supabase SQL editor, check first, then delete:
   ```sql
   select count(*) from "Booking";
   delete from "MessageLog"; delete from "Payment"; delete from "Booking"; delete from "OtpRequest";
   delete from "Customer"; delete from "RateLimitHit"; delete from "Counter"; delete from "AuditLog";
   ```
2. Set `"DEMO_MODE": "false"` and deploy.
   - The server **refuses to start** until Razorpay, the WhatsApp/SMS OTP, Turnstile, `APP_SECRET`, `CRON_SECRET` and an `https://` site URL are all set.
   - The startup error lists exactly what is missing (`lib/startup-checks.ts`).
3. Check:
   - `https://YOUR_DOMAIN/api/health` returns `ok`;
   - one real ₹1 booking and refund;
   - the owner logs in with a WhatsApp code.

### 6. Before announcing
Work through the go-live checklist in `README.md`:
- legal pages reviewed;
- real photos, prices and hours;
- Supabase backups on;
- owner phone set;
- CI green.

## Accounts and access to hand over
- **Cloudflare account:** add the new team as members (Manage Account → Members), or move the Worker to their account.
- **Supabase project:** invite them to the organisation (Organization → Team).
- **GitHub repository:** add them as collaborators.
- **Owner dashboard login:** the owner sets their own password. Staff logins are added by the owner in Settings → Staff logins.

Never commit secrets. `.env*` and `.dev.vars` are git-ignored.
