# SECURITY

## Controls in place
- **AuthN:** NextAuth v5, JWT sessions, secret from `AUTH_SECRET || NEXTAUTH_SECRET`, `trustHost: true`, custom `/login` page.
- **Credentials:** bcrypt (cost 10), `authorize()` returns `null` (generic failure) for unknown user / missing password / bad hash — no user-enumeration message on login.
- **AuthZ, layered:**
  1. `middleware.js` — role-gates `/admin`, `/vendor` (redirect), returns 401/403 for `/api/*`; public allowlist is explicit.
  2. Each handler re-checks the role — and it reads it from the **database**, not from the JWT (`hasRole` in `lib/auth.js`), so a demotion takes effect immediately. The handlers are the real enforcement point.
- **Registration:** `role` from body is **discarded**, always `PLAYER` (or `VENDOR` when explicitly chosen) — no self-elevation. Promotion only via authenticated admin API or `scripts/create-admin.cjs`. Email and Google signup both require a validated mobile for the selected country code; `lib/phone.js` is the single parser/validator and values are stored normalized as `+<code><digits>`. Google carries it in the short-lived, URL-encoded `sportferry_oauth_phone` cookie (15 min), which the callback revalidates with `isValidRequiredPhone`, clears after reading, and never uses to overwrite an existing number. Google still links to the existing account with the same email.
- **Payments:**
  - Razorpay HMAC-SHA256 signature verification (`order|payment` vs signature) server-side before confirming.
  - The payment is then **fetched from Razorpay** and must be `captured` and cover the booking amount — a signature alone is not enough.
  - A signature-verified **webhook** (`/api/payments/webhook`, `RAZORPAY_WEBHOOK_SECRET`) confirms bookings when the player closes the browser, refunds payments whose hold expired, and reconciles `refund.created`/`processed`/`failed` events into the booking.
  - Booking state transitions only inside transactions.
- **Refunds:** every cancellation calls Razorpay (`lib/refunds.js`) with a stable per-booking `receipt` (its idempotency key) and records `refundStatus`, `refundId`, the real `refundError`, and an automatic retry schedule (`refundAttempts`, `refundNextAttemptAt`). Before/after a failed create the app fetches existing refunds for the payment, so a retry can never create a second refund. `runDueRefunds` (called on existing read-path maintenance) retries due failures with backoff up to every 24h until success. The UI only claims a refund when the money actually moved.
- **Capacity:** a per-slot lock document (`models/SlotLock.js`) makes concurrent bookings for the same slot collide instead of both passing the capacity check; the loser retries (`lib/bookingTransactions.js`).
- **Secrets:** `.env*.local` gitignored; `scratch/` gitignored after incident `d3fd994`; `.env.example` contains no values.
- **Uploads:** VENDOR/ADMIN only, image MIME check, 5MB cap, file-count cap, stored on Vercel Blob (not the app host).
- **Input limits:** schema-level (maxlength, enums, min/max) + manual validation in handlers; refund amounts clamped 0–100; `pricePerHour` must be a positive number; bookable slots are restricted to one hour inside the 06:00–23:00 grid.
- **Privacy:** the public availability API returns counts only to anonymous visitors (no names, no user ids); the e-ticket page requires a session and only the customer, the venue owner or an admin may open it. Vendor booking/check-in APIs return the customer's name and email only — mobile numbers (including offline customer phones) are never sent to vendor screens.
- **Accepted disclosure — `/players` directory:** name + city of players who have set a city is visible to any **signed-in** user (anonymous visitors are redirected to `/login`). Product decision, 2026-12-02: this is the intended "find players near you" behaviour, not a bug. No email, phone, role or booking data is exposed. Revisit only if a per-user visibility toggle is added to `User`.

## Known gaps (⚠ open)
1. **Credentials login is not rate-limited** — registration, uploads, forgot-password and checkout use the shared Mongo limiter; login itself is unthrottled.
2. **No email verification (deliberately deferred)** — registration accepts any well-formed address. Google sign-in still links to an existing account with the same email; refusing it locked out real password users. `lib/email.js` (Resend) now only sends password-reset emails.
3. **No CSRF hardening beyond NextAuth defaults**; no extra origin checks on payment verify (signature check mitigates forgery).
4. ~~**No audit logging** for admin actions~~ — **fixed 2026-12-02.** `models/AuditLog.js` + `lib/auditLog.js` (`recordAudit`) now record refunds, settlements, payout status changes, withdrawal decisions, role/block changes and user/venue deletions, written from the handlers (never the client). Read them at `/admin/audit` (also `/api/admin/audit`). Remaining limit: writes are best-effort — a DB failure is logged to the console and swallowed so auditing can never break the action, so it is not a failsafe ledger.
5. **`trustHost: true`** — fine behind Vercel, must be revisited if host headers are user-controllable in the deploy target.
6. **Error detail exposure** is good (generic 500 bodies, details only to console) but no centralized logger/monitoring — production errors are only visible in Vercel logs.

## Incident history
- **Secrets in committed scratch scripts** (2026, fixed `d3fd994`): values scrubbed, directory gitignored. Rotation of any credential that lived in those files should be assumed done — verify if unsure.

## When changing auth/payments
- Any new route: decide public/private and update `middleware.js` allowlist + handler check (both). Use `hasRole` for role checks, never `session.user.role`.
- Any money change: keep writes inside a mongoose session; don't trust client amounts (price always recomputed from `venue.pricePerHour` server-side — preserve this); route every refund through `lib/refunds.js` and surface `refundStatus`.
- Never log tokens, secrets, or full request bodies containing credentials.
