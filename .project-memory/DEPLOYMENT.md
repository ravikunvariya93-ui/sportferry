# DEPLOYMENT

## Target
- **Primary: Vercel** (evidence: `.vercel` gitignored, `NEXTAUTH_URL=https://sportferry.vercel.app` in `.env.example`, Vercel Blob storage, commit `db44115` fixing a *Vercel build* conflict).
- `next.config.mjs` sets `output: 'standalone'` → also deployable as a self-hosted Node server/Docker (`.env.example` mentions a raw-IP server example).
- ⚠ Prod build (`npm run build`) and `next start` were **not verified** in this session — verify before shipping.

## Commands
| Purpose | Command |
|---|---|
| Dev | `npx next dev -p 3000` (see `../AGENTS.md`) |
| Test | `npm test` (Jest, 15 tests, ~40s) |
| Lint | `npm run lint` (eslint-config-next **pinned to 14** — do not bump to 15, breaks Vercel build with Next 14: `db44115`) |
| Build / Start | `npm run build` → `npm start` |
| Seed DB | `node scripts/seed_gujarat_venues.mjs` (and siblings; they `dotenv.config({path:'.env.local'})` themselves) |
| Promote admin | `node scripts/make-admin.js` |

## Environment variables (from `.env.example` + `.env.local`)
| Var | Purpose |
|---|---|
| `MONGODB_URI` | Atlas connection string; **required** (throws at import if missing) |
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | JWT secret; code reads `AUTH_SECRET \|\| NEXTAUTH_SECRET` |
| `NEXTAUTH_URL` / `AUTH_URL` | Public URL (trustHost: true also set) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth login |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Payments (falls back to `rzp_test_placeholder` if unset) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob venue image uploads |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Optional GA4 Measurement ID (`G-…`); when set, `GoogleAnalyticsTracker` loads gtag.js in the root layout and sends `page_view` on App Router navigations |
| `PORT` | ⚠ This machine exports `PORT=0` → random port; always pass `-p 3000` in dev |

`.env.local` is fully populated locally and gitignored (`.env*.local`). Never commit it; `.env.example` is the committed template.

**Google Analytics 4 setup:** create a GA4 property and Web data stream for `sportferry.com` in Google Analytics → Admin → Data Streams, copy the Measurement ID (`G-…`), set `NEXT_PUBLIC_GA_MEASUREMENT_ID` in Vercel Project Settings → Environment Variables (and redeploy), or in `.env.local` for local testing. No tag is injected while the variable is unset.

## Scaling — code done, external steps still needed
Implemented in the repo: expiry cleanup runs on the read paths that list or count PENDING bookings (`releaseExpiredPendingBookings`, bounded to 100 past-day rows per call), plus lazy `cleanupExpiredPayments`; there is no Vercel cron. Mongo aggregations power admin overview / payouts / vendor dashboard, the vendor booking table caps at 500 rows, public listings are cached 60s tagged `public-venues`, `prebuild` syncs indexes, and TTLs cover audit logs (1 year) and rate-limit counters (7 days).

**Explicit decisions (do not change without asking):**
- **No cron at all (2026-12).** `vercel.json` and `/api/cron/maintenance` were removed; expired PENDING is cancelled/refunded when a relevant page or API reads it. The same read-path maintenance runs `runDueRefunds`, retrying failed refunds with 5m→15m→1h→6h→24h backoff until Razorpay accepts them; account-level refusals retry 15m→1h→6h→24h, then every 6h with no daily cap. The atomic claims prevent duplicate refunds under concurrent reads; no `CRON_SECRET` or Vercel Cron plan is needed.
- **One shared MongoDB cluster** for dev and prod, as before. No split; be careful with load tests since they hit live data. The `test` database warning in the build log is informational.
- **Rate limits stay in MongoDB** (`lib/rateLimit.js`) — no Redis/Upstash.
- **Required Razorpay dashboard config (2026-12):** subscribe `refund.created`, `refund.processed` and `refund.failed` to `https://sportferry.com/api/payments/webhook` using the existing `RAZORPAY_WEBHOOK_SECRET`. If the API returns `403 Access is forbidden` for refund creation, Razorpay support must enable API refunds (and the account needs enough available balance); dashboard-issued refunds still work and the webhook reconciles them.

**Remaining external options (not requested, listed for completeness):**
1. A queue for refunds/webhook work with retries and a dead-letter queue.
2. Error monitoring (Sentry / Vercel Observability) — still an open gap in `SECURITY.md`.
3. A read replica for public listings/reports if DB CPU rises; writes stay on primary.
4. Containers via the existing `output: 'standalone'` build if serverless cold starts dominate.
5. Archival beyond the 1-year `auditlogs` TTL if compliance requires longer retention.

## Release checklist
1. `npm test` green.
2. `npm run lint` green.
3. `npm run build` completes — verified 2026-12-02; it now syncs indexes first (`prebuild`).
4. Confirm env vars set on the target (Vercel project settings).
5. Razorpay mode (test vs live keys) matches the environment.
6. Images: `images.remotePatterns` allows only Unsplash hosts — new image hosts must be added to `next.config.mjs`.

## Rollback / incidents
- Secrets incident playbook: scrub tree, gitignore location, rotate secret (`FAILURES.md` §2).
- DB fix-ups live in `scratch/` (gitignored): `perform_refund.js`, `manually_confirm_booking.js`, `process_refunds.js` — read before running; they hit the real DB.
