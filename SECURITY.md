# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report privately through GitHub: **Security and quality → Report a vulnerability** on this repository
(private vulnerability reporting). Include what you found, the steps to reproduce it, and the impact
you expect. Please don't access other people's data, run denial-of-service tests, or test against
real payments or real customers' phone numbers.

We aim to acknowledge reports within 3 working days and to tell you what we'll do within 10.

## Scope

The booking website and dashboard in this repository. Third-party services it uses (Razorpay,
WhatsApp providers, Supabase, Vercel, Cloudflare) have their own disclosure programmes.

## What we already do

`SECURITY_REPORT.md` lists every finding so far and how it was fixed; `docs/ARCHITECTURE.md`
describes the security controls. CI runs gitleaks, semgrep, npm audit and an OWASP ZAP baseline on
every push.
