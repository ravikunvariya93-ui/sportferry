# BUGS — status of every known issue (updated 2026-10-22)

## ✅ Fixed in this pass

### B1 — PII leak on the public availability API
**Fixed.** `app/api/venues/[id]/availability/route.js` now checks the session: anonymous callers get counts only (label `"Booked"`, no `userId`), signed-in callers keep the name and the profile link. Walk-in customer names were already never exposed. A malformed venue id now returns 400 instead of a Mongoose CastError → 500.

### B2 — Race on registration uniqueness
**Fixed.** `app/api/auth/register/route.js` catches the `E11000` duplicate-key error and answers 409 ("Username/Email already exists") instead of a generic 500.

### B3 — Duplicate-slot double-booking window
**Fixed.** A transaction gives snapshot isolation, not predicate locks, so two bookings for the same slot could both pass the capacity check. Every booking transaction now writes a per-slot lock document (`models/SlotLock.js`), so concurrent transactions collide on the same document; the loser aborts and the whole transaction is retried (`lib/bookingTransactions.js` → `runBookingTransaction`, 6 attempts with a short backoff). Exhausting the retries answers a clean 409 ("that slot is being booked right now"), never a 500. Verified live: 20 concurrent bookings on a 12-seat turf produced 8 bookings and 12 clean 409s — no overbooking.

### B5 — JWT role staleness
**Fixed.** The role is still baked into the JWT, but every API handler now re-reads it from the database (`lib/auth.js` → `hasRole`), so a promotion or demotion takes effect immediately instead of at the next sign-in. The middleware still uses the token's role as a coarse first gate — the handlers are the source of truth.

### B6 — Google and credentials accounts
**Corrected, then partly reverted after it broke real logins.** The app never created a second account for an email that already existed — the old bug report was stale. The real gap was the reverse: a Google sign-in for an email that belonged to a *password* account silently signed into that account, and because registration does not verify emails, someone could register another person's address and claim their later Google sign-in (pre-hogging).

Refusing the sign-in closed that hole but locked out **every player who registered with a password** (7 of 11 accounts) from the "Continue with Google" button, with only a silent redirect to explain it. Linking is what the rest of the industry does — Google has verified that the person controls the address — so the app now **links the Google identity to the existing account** and never creates a duplicate. The login page now explains any OAuth failure instead of dead-ending.

The residual pre-hogging risk stays open until registration verifies emails (see "Still open" below).

### B7 — Email uniqueness with a nullable field
**Already fixed.** `User.email` is `required: true` in the schema, so the null-duplicate case cannot happen. The bug report was stale.

### B9 — `lib/mockData.js` dead code
**Already fixed.** The file no longer exists. The bug report was stale.

## 🆕 Fixed now (from the 2026-10-22 review)

### N1 — Refunds were never executed 🔴
Cancellation only wrote `refundAmount` to the database — there was no Razorpay refund call anywhere in the app, while the UI told the player "₹1,200 refunded". Now every cancel path (player, vendor, admin, and the auto-cancel of a slot that passed) calls Razorpay through `lib/refunds.js`, and the booking records `refundStatus` (`NONE`/`PENDING`/`COMPLETED`/`FAILED`) plus the Razorpay `refundId`. The UI only says "refunded" when the money actually moved.

### N2 — No payment-status check, no webhook 🔴
`/api/payments/verify` only checked the signature; it never asked Razorpay whether the payment was captured. It now fetches the payment and requires `status === 'captured'` and an amount that covers the booking. A new `/api/payments/webhook` endpoint (signature-verified with `RAZORPAY_WEBHOOK_SECRET`) confirms bookings when the player closes the browser after paying, and refunds payments whose 15-minute hold expired.

### N3 — Unauthenticated e-ticket page leaked PII 🔴
`/bookings/{id}` loaded any booking by id with no session and printed the customer's name and email. It now requires a session and only allows the booking's customer, the venue owner or an admin.

### N4 — `create-order` validated far less than the offline route 🔴
The online route accepted a slot in the past, a 17-hour slot ("06:00 AM – 11:00 PM") and slots outside the venue's 06:00–23:00 hours, all at the 1-hour price. Both routes now use `parseBookableSlot` (`lib/ist.js`) and compare the date against the IST calendar day instead of the server's local midnight.

### N5 — "Spots left" advertised unbookable seats 🟡
The homepage and `/play-now` counted every free seat, including the ones a team owns and the side reserved for the opposing team. They now use `openSeatsFor` (`lib/capacity.js`), so the number matches what the booking API will actually accept.

### N6 — A manual approval did not confirm the rest of the turf 🟡 (superseded)
`autoConfirmIfReady` had a single caller (the payment path), so a slot filled by a mix of online bookings and a vendor-approved walk-in left the online bookings `PENDING` until the slot passed. Vendor and admin approvals were made to re-check the whole turf — but manual booking approval has since been removed entirely; only automatic confirmation remains.

### N7 — Deleting a venue deleted paid bookings 🟡
`DELETE /api/venues/{id}` used to `deleteMany` every booking. It now refuses with 409 while the venue has upcoming bookings and keeps the rest as history.

### N8 — Negative or non-numeric prices 🟢
`pricePerHour` must be a finite number > 0 on both create and update.

### N9 — Past `PENDING` bookings stayed pending in admin/vendor lists 🟡
A slot that passed without reaching 8 players could never confirm, yet only the player's `/bookings` page turned it into a cancellation. The admin bookings list, the admin dashboard's PENDING count, vendor lists and profile stats kept showing it as pending forever. The rule now lives in `lib/booking-utils.js` → `releaseExpiredPendingBookings(filter)`: it claims the booking, sets `CANCELLED` / `cancelledBy: ADMIN` / 100% refund metadata and executes the Razorpay refund. Every read path that lists or counts PENDING calls it (admin bookings API, admin dashboard, vendor data, player bookings/profile, public profile, e-ticket). Concurrent reads cannot double-refund because the claim is a conditional `findOneAndUpdate({ _id, status: 'PENDING' })`.

## 🆕 Owner portal (from the `instructions/` mockups)
### O1 — Ground Owner portal + onboarding shipped 🟢
Built the ground-owner side the mockups describe (light theme; commission later raised to 20% (mockups show 20%)): Turf + BlockedSlot models, venue `pricing`/`documents`/`onboardingStatus`, per-day-type pricing in the booking money path, blocked-turf enforcement in `allocateBooking`, a vendor sidebar (Dashboard · Calendar & Slots · Grounds & Courts · Pricing & Rules · Payouts · Customers), and a public `/list-your-ground` → `/register?role=VENDOR` → `/vendor/onboarding` 5-step wizard with admin approve/reject. Not yet built (deferred): recurring bookings, special offers, analytics, staff & access, promotions, phone/email verification, automated payouts.

## 🆕 Admin portal (from the `instructions/` mockups)
### A1 — Admin Portal expanded to the mockups 🟢
Built the 9 data-backed admin sections (Dashboard, Vendors + Vendor Details, Users, Bookings, Games & Matching, Calendar (All Venues), Payouts & Settlements, Refunds) plus "coming soon" stubs for Promotions, Reports, Support, Settings and Staff & Roles. Light theme kept, commission now **20%** (mockups show 20%). Payouts are **record-only** (`PayoutBatch`; bank transfer out of band); Refunds execute **real Razorpay**. Added `User.blocked` (enforced at sign-in) and `models/PayoutBatch.js`. Shared builders: `lib/calendarData.js` (used by vendor + admin calendars), `lib/payouts.js`, `lib/adminStats.js`, `lib/bookingRef.js`. Verified live end-to-end with a throwaway admin (approve a pending vendor, blockable user list, bulk payout → PayoutBatch, bulk refund → Razorpay FAILED for a fake payment, calendar grid, stub page), then deleted the throwaway data.

## 🆕 Admin portal audit fixes (all fixed)
- **A2 — Bulk payout over-recorded partial settlements (money) 🔴→fixed.** `PayoutBatch` now has `settledAmount`; POST stores the outstanding `payable` (not the whole period `net`) and subtraction uses `settledAmount ?? net`. Reproduced live: payable ₹760 with a ₹1,000 withdrawal, batch recorded ₹1,760 before the fix — now ₹760.
- **A3 — Admin "Games & Matching" cancel skipped refunds 🟡→fixed.** Games cancel now runs the shared `lib/cancelBooking.js` (`applyCancellation`) path, same as the admin Bookings screen: 100% refund computed and executed.
- **A4 — Blocked accounts kept session/API access 🟡→fixed.** `roleOf` selects `blocked` and returns null when set (revokes `hasRole` immediately); admin/vendor layouts gate via `hasRole`; login maps `?error=blocked`.
- **A5 — Offline booking skipped the sport check 🟡→fixed.** `POST /api/bookings` now rejects a sport not in `venue.sportTypes`, matching `create-order`.
- **A6 — Trends bucketed by UTC 🟢→fixed.** `lib/adminStats.dailyTrend` (and the vendor trend) bucket by IST day.
- **A7 — Vendor sidebar double highlight 🟢→fixed.** "Offline Booking" is `neverActive`; only "Calendar & Slots" highlights.
- **A8 — Admin calendar defaulted to UTC date 🟢→fixed.** Uses `istTodayISO()`.
- **A9 — Venue delete orphaned turfs/blocks 🟢→fixed.** Admin DELETE also removes the venue's `Turf` and `BlockedSlot` rows.
- **A10 — Bulk refund had no claim 🟢→fixed.** Refunds claim each booking atomically (`findOneAndUpdate` with `refundStatus !== COMPLETED`) before calling Razorpay.
- **A11 — Admin calendar hid non-active venues 🟢→fixed.** Lists all venues.
- **A12 — Games PATCH input validation 🟢→fixed.** Validates venue ObjectId + date/slot format (400 instead of 500).

## 🆕 Remaining mockups built (R1)
Owner: booking details + check-in (`/vendor/bookings/[id]`), Game Status with player avatars/spots/TEAM ONLY (`/vendor/games`), payout statement (`/vendor/payouts`), analytics (`/vendor/analytics`), repeat-customer directory, staff & access, settings/notifications/support tickets, recurring + special offers, Week/Month calendar views.
Admin: Promotions & Offers, Reports & Analytics (+ bookings/revenue/venues CSV, Settlement/Refund reports), Support & Tickets, Settings, Staff & Roles — all real screens replacing the stubs; Add Vendor / Add User dialogs.
Player: light-theme hero "Don't have a team? Play with real players near you!", Solo/Team/Group cards, Booking Rules strip; Upcoming Games + Top Venues kept.
Verified: 27 suites / 193 tests, lint clean, build compiled, all new pages/APIs 200 in a headless walkthrough, CSV endpoints return `text/csv`, CRUD round-trips succeeded. All throwaway records deleted (users 0, venues 0).

## 🆕 Booking audit fixes (C1–C7; reported in chat as B1–B7)
- **C1 (money) — Offline walk-ins did not auto-confirm the turf.** `POST /api/bookings` now calls `autoConfirmIfReady` for each created slot inside the transaction, like every other fill path. Verified live: 5 paid holds + 1 walk-in on one turf → all 6 `CONFIRMED`.
- **C2 (money) — A captured payment could be kept for a cancelled hold.** The webhook now refunds when an order has no live `PAYMENT_PENDING` booking (both the no-bookings and all-cancelled cases), and cancelling a `PAYMENT_PENDING` booking is rejected in the player and admin cancel routes. Verified live: locally signed webhook payloads with no hold / with a cancelled hold both took the refund branch; cancel of a payment-pending booking → 400.
- **C3 (money) — Webhook could resurrect a cancelled booking.** It now re-reads `PAYMENT_PENDING` docs inside the transaction and claims each with a conditional `findOneAndUpdate` before flipping to `PENDING`.
- **C4 — Verify signature comparison** (`verify/route.js:38`) now uses `crypto.timingSafeEqual`; signed-in bad signature → 400 (verified).
- **C5 — Client price preview drift.** `VenueDetailClient` now uses the same `hourlyRateFor(venue, date, startTime)` as `create-order` for per-slot previews/totals; header shows "From ₹…".
- **C6 — Razorpay order creation moved after capacity/block validation** inside the booking transaction, so a 409 no longer leaves an unused order.
- **C7 — Availability no longer advertises past `PAYMENT_PENDING` holds** (all non-confirmed past bookings are filtered). Verified live: stale 22:00 hold absent from the day's slot stats.
Tests 27/193, lint clean, build compiled; all fixture records deleted (ZZ users 0, ZZ venues 0).

## 🆕 Vendor end-to-end audit (V1–V12; all fixed)
- **V1 (money) — Withdrawal ignored settled payout batches.** `app/api/vendor/withdrawals/route.js` subtracted only withdrawals, so an admin settlement still left the full balance withdrawable. `lib/payouts.js` now has one `settledAmountForVendor` helper (completed/processing batches + pending/processing/completed withdrawals) used by vendor payouts, withdrawals, earnings and admin payables. Verified live: ₹10,000 online booking, ₹8,800 settled batch → `payable 0`, withdrawal returned 400.
- **V2 (money) — IST month for withdrawals** now comes from `istTodayISO()` instead of server-local `getMonth()`.
- **V3 (money) — Unpaid `PAYMENT_PENDING` holds could be approved** as CONFIRMED by vendor/admin. Both PATCH routes now reject every manual CONFIRMED write (manual approval was removed entirely); verified live 400.
- **V4 (money) — Cancellations had no atomic claim.** Vendor/player, admin bookings and admin games now claim the booking with a conditional `findOneAndUpdate` before executing a refund, so concurrent requests cannot double-refund.
- **V5 — Ticket check-in** now uses a conditional claim (`CONFIRMED` + no `checkedInAt`) and an anchored ID regex; verified live: first check-in CHECKED_IN, second ALREADY_USED, embedded 24-hex code INVALID.
- **V7 — Re-onboarding a live venue** was rejected in the API and replaced with a "Your ground is live" screen in the UI; it no longer wipes turfs or delists the venue.
- **V8 — Offers now change the price.** `rateWithOffers` (`lib/offers.js`) applies the best matching active recurring/special offer inside `hourlyRateFor`; checkout and the venue page load `venue.offers`. Verified live: 20% offer changed ₹1200 → ₹960 on the venue page.
- **V9 — Blocks can no longer be backdated or overwrite booked slots** (400/409).
- **V10 — Malformed dates/ids returned 500** on availability, popularity, games, blocks, venue detail, offline booking and checkout; they now return 400 via `isValidDateISO`/`isValidObjectId`. Verified live for seven inputs.
- **V11 — Validation drift:** staff PATCH role enum and offline booking classification now 400; past-start slots are rejected by both booking paths.
- **V12 — UI consistency:** offline-booking success copy says "Walk-in Booked!" (was "Slot Blocked!"), Game Status opens the tab that has games, and vendor booking detail scopes expired-hold cleanup to owned venues.
- Tests 27/199, lint clean; all throwaway users/venues/turfs/bookings/batches/offers deleted.

## 🆕 Final polish (V13–V16; all fixed)
- **V13 — Rate limiter is now shared.** `lib/rateLimit.js` → `sharedRateLimit` uses one atomic MongoDB `ratelimits` update, and all six API callers await it. Verified live: six forgot-password attempts returned 200, the next two returned 429 with a persisted counter. The in-memory `rateLimit` remains only for unit tests.
- **V14 — Listing prices were base rates.** Home and Explore now load active vendor/platform offers (`lib/venueOffers.js`) and show the cheapest effective rate from `hourlyRateFor`, with strike-through and %-off derived from the base rate. Verified live with a 20% offer: Tonight's Games, Featured Venues and Explore cards all showed ₹960 against ₹1200.
- **V15 — Lint/tooling:** the `VenueDetailClient` exhaustive-deps warning is gone; `RAZORPAY_WEBHOOK_SECRET` is present locally (webhook returns 400, not 503). The Razorpay dashboard still needs the URL and secret (below).
- **V16 — Phone OTP removed at request.** Deleted `/api/vendor/otp/{send,verify}`, `lib/otp.js` + test, the wizard's Send OTP/Verify controls and the `phoneOtp*` / `phoneVerified` User fields; `lib/email.js` now only sends password-reset mail. Phone number is still saved as a plain contact field. Email verification never existed as a flow.
- Tests 27/199, lint clean (only pre-existing `<img>` warnings).

## 🆕 Consistency refactor (R2; all verified)
- **Shared domain helpers:** `lib/ist.js` owns ISO date shifts/visible ranges/slot labels/booking-date formatting; `lib/pricing.js` → `displayPriceFor` is the only card-price calculation; `lib/venueOffers.js` → `loadPricedVenue` replaces inline offer loading in checkout and venue detail; `lib/bookingInput.js` centralises classification limits; `lib/serialize.js` centralises DTO shapes; `lib/bookingClaims.js` centralises atomic claims.
- **Shared API helpers:** 78 generic 500 handlers across 47 routes now call `apiError`; 15 admin guards and the vendor withdrawal guard use `apiGuards`; 429 responses use `tooManyRequests` (with `Retry-After` on checkout); list params and booking claims have single implementations. Special protocols (ticket verdicts, webhook 502, duplicate-block 200, forgot-password generic message) were left intact.
- **Shared UI:** `components/ui/` provides `StatusPill`, `StateBlock`, `StatCard`, `TabBar`, `Field`, `ModalShell`, `DataTable`, `PageHeader`; `lib/statusStyles.js` replaces local status maps; `lib/navConfig.js` is the single active-link implementation; `useSelectedCity` replaces three copied listeners. Applied to vendor earnings/games/staff/customers and admin withdrawals.
- Verified live with a throwaway vendor: public pages HTTP 200, malformed dates still 400, offer price ₹960 vs ₹1200, offline booking created 201 and grouped by `groupGames`, vendor pages render, no browser errors. Fixture deleted (users/venues/turfs/offers/bookings all 0). Tests 30 suites / 210 tests, lint clean.
- Deliberately left alone: visual redesigns, inline one-off styles, intentional edge/DB auth split, middleware+handler role checks, prototype screens.

## 🆕 Production-readiness audit — 2026-11-27 (reproduced live)

Scope: money → authz → validation → time → rate limits → data hygiene, against a production build (`next start`) and the real database. Every finding below was reproduced unless marked "by reading".

### 🔴 Open — fix before launch

**P4 — No error monitoring and no admin audit log** (`SECURITY.md` gaps 4, 6). Money-affecting admin actions (refunds, settlements, role changes, cancellations) leave no independent record. *(Still open — needs an observability decision/provider.)*

### ✅ Fixed 2026-11-27 (each re-verified against a production build)

- **P1 — Double payout on concurrent admin settlement → FIXED.** `POST /api/admin/payouts` now reads the payable and inserts the batch inside one transaction (`runBookingTransaction`), after touching a per-vendor `PayoutLock`. **Re-verified: 3 concurrent payouts for a vendor owed ₹4,400 → one `201`, two `400 "Nothing payable"`, one batch, `settledAmount` ₹4,400.** Note: the lock uses the vendor id as `_id`, not a secondary `key` — an earlier version upserted on a `key` field whose unique index did not exist in the database, so every request created its own lock and the race persisted. `_id` is always unique, so the collision holds without relying on index creation.
- **P2 — Password reset silently failing in production → FIXED.** `app/api/auth/forgot-password/route.js` now answers **503** with "Password reset email could not be sent. Please contact support…" when a token was minted but no mail provider could deliver it, instead of claiming a link was sent. `RESEND_API_KEY` and `EMAIL_FROM` are documented in `.env.example`. **Verified: 503 with the real message.** Remaining action: set the key in Vercel for reset to actually work.
- **P3 — Credentials login unthrottled → FIXED.** `lib/auth.js` `authorize()` now rate-limits by identifier (8 / 15 min) and client IP (25 / 15 min) via the shared Mongo limiter, and throws a `RateLimitedSignin` (`code: 'rate_limited'`) so `app/login/page.jsx` shows "Too many sign-in attempts…". **Verified: 9 bad credentials, then `rate_limited` from the 10th attempt on.**
- **P5 — Public venue detail exposed verification documents → FIXED.** `GET /api/venues/[id]` selects player-facing fields explicitly. **Verified: response no longer contains `documents` / the stored Blob URL.**
- **P6 — No secondary indexes on hot collections → FIXED (schema).** Added `bookings`: `{venue,date,startTime,endTime,turf}`, `{user,date}`, `{status,date}`, `{razorpayOrderId}`, `{groupId}`; `venues`: `{city,onboardingStatus}`, `{owner}`, `{createdAt}`. **Verified created in the DB: bookings 6 indexes, venues 4.**
- **P8 — Remaining inline error shapes → FIXED** in the touched routes; added `serviceUnavailable()` so 503s (payments/webhook/upload/forgot-password) share one helper.
- **P9 — Stale `booking.save()` in admin cancel → FIXED.** The cancel path now writes only the fields the refund changed via `findByIdAndUpdate`, instead of saving the pre-claim document. **Verified: status CANCELLED, cancelledBy ADMIN, refund fields persisted.**

### 🟡 Still open — hardening

- **P7 — 4 refunds stuck `FAILED`** — **resolved by deletion 2026-11-27.** All 4 were ₹1 cancelled test bookings. The owner asked to clear old booking data; a backup was written to `scratch/bookings-backup-2026-11-27T06-00-44-964Z.json` (gitignored) before `bookings` and `slotlocks` were emptied (4 → 0 and 7 → 0). Vendors/venues/users/payouts untouched; payables were unaffected because there were 0 confirmed online bookings and 0 payout batches.
- **P10 — `lib/email.js` is the only mail path**; see P2 for the required env.
- **P11 — Local env uses LIVE Razorpay keys against the production Atlas cluster** (`.env.local`: `rzp_live_*`). Split test keys + a dev database before heavier testing.
- **P12 — `autoIndex` is effectively off in production.** Indexes are declared in the schemas but production does not build them; anything relying on a *secondary* unique index (not `_id`) must not assume it exists. Apply `scripts/ensure-indexes.mjs` on deploy if you add more.

### (superseded detail for P1–P3, P5–P9 kept above for the record)

### ✅ Checked and found sound

- **Authorization:** every `/api/admin/*` and `/api/vendor/*` route has a guard (verified: the three flagged by grep use `auth()`+`hasRole` directly). Middleware enforces a coarse role gate on pages and 401s unknown APIs; handlers re-read the role from the DB, so demotion/blocking is immediate (`lib/auth.js` `roleOf` returns null when `blocked`).
- **Money in:** signature verification uses `timingSafeEqual`; `verify` then fetches the payment and requires `captured` + amount coverage; webhook is signature-verified, idempotent via claims, and refunds a capture with no live hold.
- **Money out:** every cancellation path executes the refund (`lib/refunds.js`), records `refundStatus`/`refundId`, and claims atomically first. Admin bulk refund claims each booking (`refundStatus !== COMPLETED`).
- **Withdrawal race:** **reproduced clean** — two concurrent withdrawals → one `201`, one `409`, exactly one document, no over-withdrawal (unique index `{vendor, month, year}`).
- **Overbooking:** slot lock + transaction + retry; malformed `page`/`date`/`id` now 400 instead of 500.
- **Public PII:** availability API returns counts only to anonymous callers; no walk-in names anywhere.
- **Build/runtime:** `npm run build` → 89 static pages; `next start` serves `/` `/login` `/explore` 200, `/api/admin/*` 401 anonymous; deployed `sportferry.com` 200 on home/explore/login. Tests 32 suites / 217 pass; lint clean apart from pre-existing `<img>` warnings.
- **Webhook registration:** live Razorpay account has exactly one active webhook at `https://sportferry.com/api/payments/webhook` subscribed to `payment.captured`.
- **Stale-data hygiene:** 0 expired `PAYMENT_PENDING` holds, 0 `PENDING` bookings past their slot, 0 cancelled bookings with an unexecuted refund besides P7.

## 🧪 Vendor dashboard audit — 2026-12-02 (all fixed)
Scope: every vendor page/route, the sidebar, shared libs, schemas and the docs. Findings ranked money → privacy → validation → correctness → UI. Fixed in one pass:
- **V17 (money) — Withdrawals invented gross/commission 🔴→fixed.** `POST /api/vendor/withdrawals` derived `gross = net ÷ (1 − commission)`, so a ₹800 net withdrawal claimed a ₹1,000 gross and a ₹200 commission that was never charged. The record now stores the net payout with zero further deduction (the balance is already net of commission), and the vendor earnings/payouts and admin withdrawals tables show Paid / Net Payout instead of fabricated Gross/Commission. Existing rows were left untouched (historical).
- **V18 — Auto-confirm threshold contradiction 🔴→fixed.** Docs said 6, runtime/tests/UI said 8. `CONFIRM_PLAYERS = 8` is canonical; every screen now interpolates that constant instead of hardcoding, and `.project-memory/*` was swept for "6 players".
- **V19 — Admin auto-confirm toggle was dead 🟡→fixed.** `rules.autoConfirm` was written but never read. `lib/platformSettings.js` → `autoConfirmEnabled()` now gates `autoConfirmIfReady` (default on; with the toggle off bookings stay PENDING); covered by a unit test. Manual approval was later removed entirely.
- **V20 — Customers page showed ₹0 spend 🟡→fixed.** The DTO field is `spent`; the table/CSV read `totalSpend`.
- **V21 — Vendor "Venue name" setting was a no-op 🟡→fixed.** PATCH now writes through to `Venue.name` (the field players and the dashboard read) and GET prefers it, instead of saving an unused `VendorSettings` copy.
- **V22 — Payout statement CSV mangled cells 🟡→fixed.** `.slice(0,10)` truncated references and left raw ISO dates; dates use `formatBookingDate`, withdrawal periods read `Nov 2026`.
- **V23 — Two mobile navs on vendor pages 🟡→fixed.** The global `MobileNav` now also hides on `/vendor/*` (VendorSidebar ships its own chip strip).
- **V24 — `/vendor/scan` had no entry point 🟡→fixed.** Added "Scan Ticket" to the sidebar and mobile strip.
- **V25 — Occupancy KPI used lifetime demand over a fixed month 🟢→fixed.** New pure `occupancyPct` compares the last 30 days of players against a 30-day capacity, with tests.
- **V26 — Blocked slots could be created but not released 🟢→fixed.** Block Turf now lists the date's blocks with a Release action (uses the existing DELETE route).
- **V27 — Offers were vendor-wide 🟢→fixed.** `VendorOffer.venue` (optional) scopes an offer to one venue; the pricing form lets the owner pick "All my venues" or one venue, and the public price filter honours it. Toggle/delete now surface failures.
- **V28 — Validation/copy drift 🟢→fixed.** Turf PATCH reuses `normalizeTurfSize`; booking detail uses `formatBookingDate`/`formatSlotLabel`; the withdrawal conflict message names the month instead of today's date; `VendorBookingsTable` fixtures use `DD-MM-YYYY`.
Verified: `npm test` 33 suites / 229 tests pass, lint clean apart from the pre-existing `<img>` warnings, `/` 200 and every touched vendor/admin route answering (307 for pages, 401 for APIs when anonymous).

### Second pass — 2026-12-02 (re-audit of the fixes above; all fixed)
- **V29 (regression I introduced) — Admin offer PATCH erased the venue scope 🔴→fixed.** After adding `VendorOffer.venue`, the admin route re-normalised with `venueId` omitted, so any admin edit reset a venue-scoped offer to "all venues" and it leaked into every venue's pricing. It now carries the stored `venue` forward when the body omits it.
- **V30 (regression I introduced) — `Venue.pricePerHour` floor could hard-fail legacy saves 🟢→reverted.** Raising the schema `min` to 1 would make any save of a pre-existing ₹0 venue fail validation. The APIs already reject `≤ 0` on create/update, so the schema floor stays at 0 and the rule lives in the routes.
- **V31 — Venue delete destroyed cancelled booking history 🟡→fixed.** `DELETE /api/venues/[id]` ran `deleteMany({ status: 'CANCELLED' })` right after a comment saying cancelled bookings stay as history, erasing the only record of refunds already paid. The delete is gone; history is left intact.
- **V32 — Vendor delete copy promised a cascade that does not happen 🟢→fixed.** "This will also delete all associated bookings" contradicted the 409-on-upcoming behaviour; the confirm now states that past bookings are kept and upcoming bookings block deletion.
- **V33 — Scan/key display drift 🟢→fixed.** `ScanTicketClient` had its own `timeLabel`, printed the raw ISO `dateISO` and an ungrouped `₹amount`; it now uses `formatSlotLabel`, `formatBookingDate` and `formatINR`. `VendorBookingsTable` likewise renders amounts through `formatINR`.
- **V34 — Scanned e-ticket QR always failed 🔴→fixed.** The QR encodes `http(s)://<host>/bookings/<id>`, but `POST /api/vendor/verify-booking` accepted only a bare 24-hex id, so every camera scan and pasted ticket link returned `INVALID`. `parseBookingId` now extracts the id from a ticket URL as well; covered by route tests.
- **V35 — Customer mobile shown to vendors 🟡→fixed.** `POST /api/vendor/verify-booking` returned `customerPhone` and the scan screen rendered it as a `tel:` link. The API now populates only `name email`, omits phone from the payload, and the scan UI shows email only. Privacy/SECURITY docs updated.
- Added `navConfig` cover for the new Scan Ticket entry and sibling vendor routes.
Verified again: 33 suites / 230 tests pass, lint clean (only `<img>` warnings), `/` 200, `/vendor/scan` 307 → `/login`, `/api/vendor/offers` 401, unknown venue 404.

## 🧪 Player dashboard audit — 2026-12-02 (all fixed)
Scope: player pages (home, explore, venue, bookings, ticket, profile, public profile, play-now, players), both nav shells, player APIs and the User/Booking/Venue schemas. GET probes only; nothing signed-in was reproduced.
- **PL1 — Tournaments page was empty 🟡→removed.** `app/tournaments` hardcoded `const tournaments = []`, so the list was permanently empty (and it also shipped 300 lines of `SAMPLE_TOURNAMENTS` fake data in its client). Removed the route entirely plus docs references; there was no footer/nav link to update.
- **PL2 — Find Players advertised features that do not exist 🟡→fixed.** Removed the dead "Invite to game"/"Message" icon buttons, replaced the "across Gujarat" claim (the app lists India-wide cities) with a plain count, dropped the unused `currentUserId` prop, and rewrote the "Coming soon" note to describe what the page actually shows.
- **PL3 — Player stats disagreed per screen 🟡→fixed.** `/profile` counted a booking as played only after its slot *end* and counted cancelled-by-expiry rows as past; `/profile/[id]` used the slot *start*. One pure helper, `lib/profileData.js → summarizePlayerBookings`, now drives `/profile`, `/profile/[id]` and the admin view; covered by `lib/profileData.test.js`.
- **PL4 — Public profile leaked email + role 🟡→fixed.** `getPlayerProfileData` returned `email` and `role` and the DTO was rendered on a page any signed-in player can open. Both are gone from the DTO.
- **PL5 — Avatar initials inconsistent 🟢→fixed.** `initialsOf` (`lib/format.js`) is now the single avatar helper: Sidebar was not uppercasing, MobileHeader could render an empty string, and ProfileClient/ProfileHeader showed a generic icon instead of initials.
- **PL6 — Fabricated labels 🟢→fixed.** Explore hardcoded sports to `['Box Cricket']` (now derived from venue `sportTypes`); Tonight's Games badge said "Intermediate/All Levels" from `venue.rating` (now shows the venue's sport).
- **PL7 — Money rendered without grouping 🟢→fixed.** `/bookings`, booking card, e-ticket amount and profile recent-bookings now use `formatINR`; the ticket's slot line uses `formatSlotLabel`.
- **PL8 — Profile phone was never validated 🟢→fixed.** New `isValidPhone` (shared with the vendor-onboarding rule) rejects a malformed number on `PATCH /api/profile` with 400; name/city are length-capped.
- **PL9 — Signed-out players had no sign-in affordance 🟢→fixed.** The Sidebar and MobileNav only dropped Profile/Bookings when signed out; both now show a "Sign In" item instead of a nav with no account path.
- **PL10 — Brand casing drift 🟢→fixed.** "SportFerry" → "Sportferry" in the Razorpay checkout name and two instructions strings.
- **PL11 — Players directory showed relative time 🟢→fixed.** Replaced the local `timeAgo` with `formatBookingDate`, matching the app-wide `DD-MM-YYYY` rule.
- **Retracted while checking:** (a) `apiFetch` returns a *cached* `json()`, so the `await res.json()` call sites are not double-reads; (b) an "All Slots" `400` from `/api/venues/popularity` was cmd escaping — properly encoded it returns `200`; (c) the Explore "All Slots becomes unreachable" theory is false, `parseSlot('All Slots')` returns null so the past-slot guard never fires.
- **Accepted by the owner (2026-12-02):** the players directory exposing name + city to signed-in users is intended behaviour, not a defect — recorded in `SECURITY.md` under accepted disclosures. Anonymous visitors still get redirected to `/login`.
Verified: 34 suites / 237 tests pass, lint clean apart from the pre-existing `<img>` warnings, `/` and `/explore` 200, `/tournaments` 404, `/players` `/bookings` `/profile` `/play-now` 307 → `/login` when anonymous.

### Player second pass — 2026-12-02 (re-audit of the fixes above)
- **PL12 — Play Now sold slots outside the grid 🔴→fixed.** `getNextSlots` built "the next two hours" by wrapping the clock, so after 22:00 IST it offered **00:00–01:00 and 01:00–02:00**, which no venue sells and the booking API rejects (`parseBookableSlot`). Extracted to `lib/ist.js → nextBookableSlots`, which stops at the 23:00 slot and returns `[]` once the day is over; the page now guards the synthetic-venue fill so an empty window cannot invent games. Covered by `lib/ist.test.js` (19:30 / 22:15 / 23:00 IST cases).
- **PL13 — Play Now inflated "availability" 🟡→fixed.** The empty state claimed "Be the first to create a game" (there is no create-a-game flow; that button only went to `/register`), and the hero said "Join instantly, no team required" while the rule is "confirm at 8 players". Both rewritten; the redundant create-game CTA is gone.
- **PL14 — Venue checkout showed ungrouped amounts 🟡→fixed.** The booking screen (highest-traffic money surface) printed `₹{n}` for seat price, per-hour rate, strike-through base, per-booking subtotal and cart total — now `formatINR` throughout (₹2,400, not ₹2400).
- **PL15 — Bookings refund lines ungrouped 🟢→fixed.** Refund amount + preview now use `formatINR`.
- Checked for regressions in my own earlier fixes: `getPlayerProfileData` is also used by the admin user page, which never read the now-removed `email`/`role` — no impact. The mojibake seen in PowerShell output (`â‚¹`) is console decoding only; grep confirms the files hold `₹`.
Verified again: 34 suites / 238 tests pass, lint clean (only `<img>` warnings), `/` and `/explore` 200, `/tournaments` and unknown venue 404, player pages 307 → `/login`.

## 🧪 Admin dashboard audit — 2026-12-02 (all fixed)
Scope: 36 admin UI files, 17 admin APIs, `lib/payouts.js`, `lib/adminStats.js`, the admin sidebar/layout and the Venue/User/Booking/Staff schemas. GET probes only; nothing signed-in was reproduced.
- **AD1 (money) — Admin venue delete cancelled paid bookings without refunding 🔴→fixed.** `DELETE /api/admin/venues` ran `updateMany({venue}, {status:'CANCELLED'})` with no claim, no refund and no `cancelledBy` stamp. It now refuses with 409 while any `PENDING`/`CONFIRMED`/`PAYMENT_PENDING` booking exists (same rule as the vendor and player paths), and only removes the venue's turfs/blocks — booking history is kept.
- **AD2 (money) — Settlements double-subtracted 🔴→fixed.** A withdrawal and the payout batch recorded for it both counted in `settledAmountForVendor`, so the same money was subtracted twice and the vendor looked overpaid (or under-payable). It now takes `max(withdrawals, batches)`; rejected rows still restore the balance. Tests cover both.
- **AD3 (money) — Payout batches could be re-opened 🟡→fixed.** `PATCH /api/admin/payouts` allowed any batch to flip status, so a COMPLETED batch could be marked FAILED, dropping out of the settled total and making the same earnings payable again. Only `PROCESSING` batches can transition now (conditional update + 409 on a race).
- **AD4 — Deleting a user orphaned their data 🟡→fixed.** `DELETE /api/admin/users` deleted the account regardless of bookings/venues, leaving rows pointing at a missing user (admin lists then showed "Walk-in"). It now refuses with 409 and explains, matching `DELETE /api/profile`.
- **AD5 — Dashboard counters disagreed with the Bookings page 🟡→fixed.** "Today"/"this month" used server-local midnight while the bookings tabs use IST days — a 5½-hour disagreement daily. Both now use `getISTDayRange`.
- **AD6 — Fill Rate assumed 4 turfs per venue 🟡→fixed.** Denominator is now `totalTurfs × 6 × 2 × 30` instead of `activeVenues × 4 × …`.
- **AD7 — Refund queue never emptied 🟡→fixed.** It listed every cancelled booking, and `NONE` mapped to `PENDING`, so walk-ins and no-refund-tier cancels counted as owed money forever. The query now filters `refundAmount > 0` and `NONE` maps to `NONE`.
- **AD8 — Users page mislabelled roles 🟡→fixed.** The list contains players, vendors and admins; the title/breadcrumb now says "Users" and the subtitle states all three.
- **AD9 — Staff implied real roles 🟡→fixed (copy).** Staff records carry no credentials or permissions; the subtitle now says so explicitly rather than implying access control.
- **AD10 — Reports page under-reported 🟡→fixed.** It sampled 100 bookings and labelled the total "Gross (sample)"; it now loads the same 5,000-row window as the CSV exports and labels it "Gross (confirmed)".
- **AD11 — Promotions hid offer scope 🟢→fixed.** The admin offers API now populates `venue`; the table gained an "Applies to" column (venue name, "All owner venues" or "All venues") and flat prices render via `formatINR`.
- **AD12 — Ticket replies could be attributed to anyone 🟢→fixed.** `PATCH /api/admin/tickets` took `author` from the request body; it now uses the signed-in admin's name, and validates the status enum.
- **AD13 — Sidebar polish 🟢→fixed.** Admin avatar uses `initialsOf`, the hardcoded "Super Admin" label is now "Admin", and the "Users (Players)" nav label is "Users". Removed the dead `/admin/venues` route (pure redirect to `/admin/vendors`; the API `/api/admin/venues` is untouched).
- **AD14 — Admin audit log 🟡→added.** New `AuditLog` model + `lib/auditLog.js → recordAudit` write an independent, append-only row for refunds, settlements, payout status changes, withdrawal decisions, role/block changes and user/venue deletions — from the handlers, not the client. New `/admin/audit` page with an action filter and `/api/admin/audit` (admin-only, 401 anonymously). Closes the long-standing P4 gap; `AuditLog` added to `scripts/ensure-indexes.mjs`. Covered by `lib/auditLog.test.js`.
- **AD15 — Nav labels now match page titles 🟢→fixed.** Sidebar/title drift: "Vendors (Ground Owners)" → "Vendors" and "Refunds (Cancelled Bookings)" → "Refunds" (both in nav and heading); Calendar/Support keep their longer shared form.
- **Left open:** audit writes are best-effort (a write failure is logged and swallowed so it can never break the money action) — a true failsafe ledger would need a transaction with the action itself.
Verified: 35 suites / 243 tests pass, lint clean apart from the pre-existing `<img>` warnings, admin pages 307 → `/login`, admin APIs (including the new `/api/admin/audit`) 401 anonymous, removed `/admin/venues` behaves identically to any nonexistent admin path.

## 🔗 Cross-role integration audit — 2026-12-02 (all fixed)
Traced each handoff between the three roles: booking lifecycle, money, visibility, permissions, settings and venue lifecycle.
- **X1 (money) — Suspended/rejected venues still took money 🔴→fixed.** Admin suspension removed a venue from Explore (`PUBLIC_VENUE_FILTER`) but `/api/payments/create-order` and `/api/bookings` only checked id + sport, so an already-open venue page could still complete a Razorpay payment or walk-in. Both routes now answer 409 with "This venue is not currently accepting bookings." when `onboardingStatus` is set and not `ACTIVE`.
- **X2 (money) — Commission was recomputed from the constant, not the snapshot 🔴→fixed.** Bookings snapshot `commissionPercent`/`commissionAmount` at creation, but vendor earnings, vendor payouts, withdrawals and the admin payable table all recomputed with today's `COMMISSION_PERCENT` — changing the rate silently restated every historical booking and made the roles disagree. New `lib/payouts.js → bookingCommission(booking)` is the single source: all four call sites now read the snapshot and fall back to the constant only for legacy docs with none. Covered by 5 new tests.
- **X3 — Notification toggles were inert across roles 🟡→fixed (copy).** Vendor (sms/email/slotFill/reminders) and admin automation flags are stored but nothing sends them; both settings screens now say so instead of implying alerts are delivered.
- **X4 — Admin-created vendors bypassed approval 🟡→fixed.** `POST /api/admin/vendors` created the venue `ACTIVE`, while self-onboarding always yields `PENDING`; it now starts `PENDING` so both trust paths pass the same approval gate.
- **X5 — Withdrawals could not be rejected once processing 🟡→fixed.** The API allowed `PROCESSING→COMPLETED` only from the UI, so a stuck request kept its amount deducted forever. Rejection is now allowed from `PENDING` **and** `PROCESSING`, refused once `COMPLETED`, and the admin row gained a Reject action for processing requests.
- **X6 — Cancellation wording differed by path 🟢→fixed.** The player list synthesised "Slot passed without enough players" while the expiry job stored "…(auto-refunded)"; the list now matches the stored reason so all three roles read the same text.
- ~~Left open: no vendor-level suspension, staff roles without access control~~ — both addressed below (S1, S2).
Verified: 35 suites / 248 tests pass, lint clean apart from `<img>` warnings, public pages 200, `/tournaments` and unknown venue 404, and `POST /api/bookings` / `/api/payments/create-order` still 401 anonymously (the new 409 gate runs after auth).

## 🗑️ Staff removed + vendor suspension — 2026-12-02
- **S1 — Admin Staff module removed end to end.** Deleted `/admin/staff` page + `StaffClient`, `/api/admin/staff` and `/api/admin/staff/{id}`, `models/Staff.js`, the sidebar entry and the `ensure-indexes` reference; docs updated. It was a directory that implied access control it never had. The only remaining "staff" string is the player guideline "respect … venue staff".
- **S2 — Vendor-level suspension 🟡→added.** `User.suspensionReason: 'SUSPENDED'` + the existing `blocked` flag model a *reversible* vendor suspension: the admin Users row shows a Suspend/Restore action for `VENDOR` accounts only (`PATCH /api/admin/users { suspended: true|false }`). Suspension sets `blocked`, so `roleOf()` returns null and every vendor API/page is refused instantly; the stored `role: 'VENDOR'` remains so Restore works without a re-promotion. Recorded in the audit log as `vendor.suspend` / `vendor.restore`.
- **S2a — Suspended vendor's venues stop taking bookings.** `lib/venueOffers.js → blockedOwnerIds` marks a blocked/suspended owner's venues as `SUSPENDED` in the public DTO, so the X1 gate in both booking routes refuses them even when the venue's own `onboardingStatus` is still `ACTIVE`. Pure + unit-tested (`lib/venueOffers.test.js`).
- **S2b — Clearer lock-out copy.** The vendor layout redirects a suspended vendor to `/login?error=suspended` with a dedicated message instead of a bare login bounce, and the vendor venues list flags non-active venues as "not accepting bookings".
- Verified: 36 suites / 251 tests pass, lint clean (only `<img>` warnings), staff source files/dirs and model removed (route manifest shows none), admin pages 307 → `/login` and admin APIs 401 anonymously after a clean dev-server restart.
- **Note:** `suspensionReason` is a new User field; existing docs read as `''` (not suspended), and `scripts/ensure-indexes.mjs` needs no change (no new index).

## 🧾 Vendor approval facility + registration flow check — 2026-12-02 (browser-verified)
Traced `/list-your-ground` → `/register?role=VENDOR` → `/vendor/onboarding` (5 steps) → PENDING → admin review → ACTIVE, using throwaway accounts in a real browser (3 sessions: vendor, admin, second vendor). All temp records deleted afterwards (users 0, venues 0, audit 0).
- **VA1 — Approval had no reason, history or audit 🟡→added.** `PATCH /api/admin/venues` now accepts `note`, stores `Venue.reviewNote` + `reviewedAt` on approve/reject, and records `venue.approve` / `venue.reject` / `venue.suspend` / `venue.reactivate` in the audit log (transition mapping in `lib/venueReview.js`, unit-tested). Approve/Reject now confirm first, and Reject prompts for the reason.
- **VA2 — Rejected venues could not be re-approved from the list 🟢→fixed.** The list now shows "Approve anyway" for REJECTED and "Reactivate" for SUSPENDED (the detail page already did).
- **VA3 — Bulk approval 🟢→added.** "Approve all pending (N)" on the Vendors page approves every pending venue in view, behind a confirm.
- **VA4 — Vendors were blind to their review state 🟡→fixed.** The dashboard shows a status banner — awaiting approval, rejected with the admin's note, or suspended — and the venues list shows the note. The onboarding page no longer claims "your ground is live" for a REJECTED venue that happens to have old bookings.
- **VA5 — Required documents were not enforced 🟡→requirement removed by owner decision (2026-12-15).** The wizard used to block Review until ID and venue proof were uploaded. Documents are now explicitly optional (all three uploads labelled optional, no step-3 guard); `lib/onboarding.js` and `POST /api/vendor/onboarding` already accepted empty `documents`, so no schema/API change was needed. Pricing validation remains on the Venue & Turfs step.
- **VA6 — City prompt leaked into the portals 🟢→fixed (found in browser).** `LocationModal` appeared over `/admin/vendors` and the vendor dashboard/onboarding. It is now suppressed on `/admin`, `/vendor` and `/list-your-ground`.
- **VA7 — Delete dialog copy 🟢→fixed.** Vendors delete modal said "All associated bookings will be cancelled", contradicting the 409-on-live-bookings rule.
- **Verified in browser:** role preselect + CTA copy on register; wizard validation; PENDING venue hidden from `/explore`; vendor banner; admin Pending tab count; Reject-with-reason prompt; audit rows showing `from → to`, venue, owner and note; approval flips the venue to ACTIVE and makes it publicly visible; vendor banner clears.
- **Note (environment):** a Mongoose **schema** change (e.g. new `Venue` field) is not picked up by a running `next dev` because the model is cached — restart the dev server after editing a model, or writes silently drop the new field.
Verified: 37 suites / 255 tests pass, lint clean apart from `<img>` warnings.

## 🧹 Code standardization — 2026-12-02
Repo-wide sweep after the three audits; no behaviour change intended.
- **Money:** every raw `₹{n}` / `` `₹${n}` `` in player, vendor and admin screens now uses `formatINR` (venue cards, Tonight's Games, Featured Venues, Play Now, VenueModal, venue list, pricing preview, onboarding review, admin bookings including refund lines).
- **Avatars:** every `.charAt(0)?.toUpperCase()` in player/vendor/admin UI replaced by `initialsOf` with an explicit fallback.
- **Status styling:** player booking card, vendor bookings table, offline-booking history, e-ticket and vendor booking detail now use `lib/statusStyles.statusStyle`; the player card keeps its per-status border via overrides. Added `statusTone` + `adminBadgeClass(status, styles)` and removed all eight duplicated admin `STATUS_BADGE`/`BADGE` maps (overview, bookings, payouts, withdrawals, refunds, vendors, vendor detail, support, games, promotions). The special `badgePaymentPending` class is preserved by the helper.
- **Labels:** the two hand-rolled title-case expressions now use `titleCase`.
- `lib/format.test.js` and `lib/statusStyles.test.js` cover the new helpers.
- **Left alone on purpose:** `lib/calendarStatus.STATUS_STYLES` is a different domain (slot-grid availability statuses), and `AdminOverviewClient.STATUS_DOT` uses a deliberately brighter green for activity dots.
- Verified: 37 suites / 259 tests pass, lint clean apart from `<img>` warnings, all key routes respond.

## ⚡ Scalability pass — 2026-12-02
Implemented at the time: scheduled `/api/cron/maintenance` (vercel.json, every 5 min) replaced the 12 inline `releaseExpiredPendingBookings`/`cleanupExpiredPayments` calls that ran money moves on page reads; the batch was bounded to 100 and the e-ticket derived a display-only status until the job ran. **Superseded 2026-12:** the cron and `vercel.json` were removed and cleanup is back on the relevant read paths, with real DB status updates instead of display overrides. Mongo aggregations now power admin overview KPIs/trend/mix, admin payables and the vendor dashboard stats; vendor booking tables cap at 500 rows (stats still aggregate all rows). Public home/explore share a 60s cache tagged `public-venues`, invalidated on venue writes. `prebuild` runs `ensure-indexes` (13 models + ratelimits TTL); Booking gained `{status,createdAt}`, audit logs a 1-year TTL. 37 suites / 259 tests pass, `npm run build` compiled 85 pages with the cron route. **Decided not to do:** no `CRON_SECRET` (the route uses Vercel's cron request markers or an admin session), no dev/prod DB split, no Redis/Upstash. Optional future items (queue, monitoring, read replica, containers) are listed in `DEPLOYMENT.md`.

## 🔑 Vendor gate message fix — 2026-12-02
**Wrong "suspended" message for non-vendors 🟡→fixed.** `app/vendor/layout.jsx` used `hasRole()` alone, which returns false for a player *and* for a suspended vendor, so a stale `VENDOR` JWT with a `PLAYER` DB row (e.g. after an account is deleted/recreated) landed on `/login?error=suspended`. The layout now reads the user row directly and distinguishes: non-vendor → "Ground owner access required" with a "List your ground" link; suspended vendor → the support message; ordinary block → blocked message. Reproduced in a browser with a throwaway account and verified the new copy; temp user deleted (2 users remain: admin + the player). 37 suites / 259 tests pass.

## 🏙️ Onboarding city dropdown — 2026-12-02
`app/vendor/onboarding/OnboardingWizard.jsx` City * is now a grouped `<select>` built from `lib/indiaCities.INDIA_STATES` (233 cities, `<optgroup>` per state) instead of a free-text input. Existing venues whose city is outside the list keep that value as an extra option. Browser-verified: dropdown renders with state groups and selection persists; temp vendor deleted (2 users remain). 37 suites / 259 tests pass.

## 🗺️ Map picker on onboarding — 2026-12-02
`Complete Address *` on `/vendor/onboarding` now has a pin picker: paste a Google Maps link / `lat, lng`, use the browser's location, or open Google Maps seeded with the address and copy the spot's link; a `mapsEmbedUrl` iframe previews the pin. Extracted the existing `VenueModal` picker into `components/LocationPicker/LocationPicker.jsx` and wired both screens to it. Coordinates are normalized via `normalizeCoords` in `lib/onboarding.js` and restored from `venue.location` in the onboarding page; the Venue model already had the field. Browser-verified: link `...@23.0225,72.5714...` → preview iframe + "Open in Maps" link, submit 201, DB stored `{lat:23.0225,lng:72.5714}`; test venue/turf/vendor deleted. 37 suites / 259 tests pass.

## 🖼️ Image uploads on a private Blob store — 2026-12-02
**"Image upload failed. Please try again." 🟠→fixed.** The configured `BLOB_READ_WRITE_TOKEN` belongs to a *private* Vercel Blob store, but `app/api/upload/route.js` always used `access: 'public'`; SDK error: "Cannot use public access on a private store." `putVenueImage` now tries private first (falling back to public when the store is public) and returns `/api/blob?pathname=…` for private blobs. New `app/api/blob/route.js` streams only `venues/*` paths via `get(pathname,{access:'private'})`; `middleware.js` allowlists it so venue photos remain public catalogue content. Invalid paths return 400. Browser-verified: upload in onboarding succeeded, stored URL rendered as `image/png` (200, 35055 bytes) without a session; test blobs/vendor deleted. 37 suites / 259 tests pass.

## 🏷️ Pricing label wording — 2026-12-02
UI copy in onboarding, the admin VenueModal and venue detail now reads "Pricing (₹ per hour)" / "per hour" instead of "per 6 players / hour". **Pricing maths is unchanged:** `priceForPlayers` still charges `hourlyRate × playersCount ÷ 6`, so the stored rate remains the price of one full six-player side. If flat per-hour charging is wanted, that is a separate pricing-rule change.

## ⏰ Peak tier replaced by grouped 6–10 AM rate — 2026-12-02
Removed `PEAK_HOURS`, `isPeakSlot` and `pricing.peak` everywhere (schema, APIs, rate engine, UIs, seed/migration scripts, tests, docs). Added `MORNING_HOURS = { start: 6, end: 10 }` and `pricing.weekdayMorning` / `weekendMorning`: **one grouped rate per day type** covers the four 1-hour slots starting 06:00, 07:00, 08:00 and 09:00 (verified vendor's intent — they enter one price so they don't have to price each slot). `baseHourlyRateFor` uses the morning rate when >0, else weekend/weekday; the legacy `pricePerHour` mirror is untouched. Onboarding and `/vendor/pricing` now use one shared `components/PricingFields/PricingFields.jsx` with exact labels "Weekday (Monday - Friday)" and "Weekend (Saturday, Sunday)", plus a "6–10 AM rate (₹ per hour)" under each. Browser-verified: saved morning rates prefill the pricing screen and a save persists (`weekdayMorning: 1250`); test venue/vendor deleted. Dev server was restarted because a running instance kept the old Mongoose schema and stripped the new fields. 37 suites / 260 tests pass.

## 🕕 Six grouped price bands — 2026-12-02
The single 6–10 AM field was generalised to `PRICE_BANDS`: 06–10, 10–14, 14–18, 18–22, 22–02 (wraps midnight), 02–06, each as one grouped ₹/hour rate per day type in `pricing.weekdayBands` / `weekendBands`. `priceBandIdFor(startTime)` + `baseHourlyRateFor` apply the matching band over the day rate; `normalizePriceBands` is shared by onboarding and `PATCH /api/vendor/venue/:id`. `PricingFields` renders all six under each of "Weekday (Monday - Friday)" / "Weekend (Saturday, Sunday)"; admin detail summarises set bands. Browser-verified: all 12 rates prefill on `/vendor/pricing`, a save persisted `weekdayBands['06-10'] = 650`, test venue/vendor deleted. **Caveat:** bookable slot starts are still 06:00–23:00 (`lib/ist.js`), so the 02–06 band is stored but cannot be booked until opening hours are extended; no hours were changed here. Dev server restarted to reload the Mongoose schema. 37 suites / 262 tests pass.

## 🧹 Regular rate removed; 06–10 AM is the base — 2026-12-02
Dropped `pricing.weekday`/`weekend` and the "Regular rate (₹ per hour)" inputs from schema, APIs, onboarding, pricing screen and admin detail. Each day now has only its six band rates; `pricePerHour` mirrors the weekday 06–10 AM band and any unset band falls back to that day's 06–10 AM rate. `PricingFields` auto-fills the other five bands when 06–10 AM changes, but each stays individually editable (confirmed with the vendor). Onboarding requires a positive weekday 06–10 AM rate. Browser-verified: no Regular rate field, base change fills all six, individual override survives, saved DB has band-only pricing and `pricePerHour: 850`; test venue/vendor deleted. Dev server restarted for the schema change. 37 suites / 262 tests pass.

## ➕ Add Venue opens the wizard — 2026-12-02
`/vendor/grounds` "Add Venue" no longer opens the `VenueModal` "Register New Venue" dialog; it routes to `/vendor/onboarding?new=1`. `app/vendor/onboarding/page.jsx` reads `searchParams.new` and skips loading the owner's first venue for that flag, so a vendor with an ACTIVE venue gets a blank wizard instead of the "Your ground is live" hold page; the unflagged URL still resumes their venue. "Edit" on an existing venue still uses `VenueModal`. Browser-verified: with an ACTIVE venue, Add Venue landed on the wizard (no modal, no hold page) and plain `/vendor/onboarding` still showed the hold page. Test records deleted; an unrelated venue created by another session was left untouched. 37 suites / 262 tests pass.

## 🔄 Approve Vendors badge staleness — 2026-12-02
`app/admin/page.js` counts `Venue.countDocuments({ onboardingStatus: 'PENDING' })` correctly; the reported "0 pending" was a **stale server-rendered payload** on an admin page left open while a venue was submitted. Fresh loads showed the right count. `AdminOverviewClient` now renders the badge through a small `PendingVendorCount` that re-reads `/api/admin/venues?status=PENDING&counts=1&limit=1` on mount, on window focus and every 30s (initial server value is still used immediately). Browser-verified: with the page open, inserting a PENDING venue changed 1 → 2 on focus and deleting it changed 2 → 1. Temp admin/venue deleted; the unrelated "Sagwadi Royals" venue was untouched. 37 suites / 262 tests pass.

## 🔁 Sign In to Book returns to the booking panel — 2026-12-02
`VenueDetailClient.handleBook` previously pushed bare `/login`, so a new player finished sign-up on `/`. It now saves the current `bookingForms` in `sessionStorage` and sends `callbackUrl=/venue/{id}?restore=1`; on return the client restores the selections (date, slot, players, class, team) and clears the flag from the URL. The login **Sign up** link carries the same callback, and `app/register/page.jsx` honours same-site `callbackUrl` for credentials and Google sign-up (with the same open-redirect guard as login), falling back to the old role redirects. Browser-verified: anonymous user selected an 08:00 PM slot → Sign In to Book → Sign up → registered → landed back on the venue with "Booking 1: 02-12-2026 • 08:00 PM – 09:00 PM • 1p" and a "Book Now" button. Test accounts/venue deleted; unrelated user data left untouched. 37 suites / 262 tests pass.

## 📱 Mobile number required at registration — 2026-12-02
`app/register/page.jsx` adds a required **Mobile number** field (`type="tel"`, +91 placeholder) using the existing `isValidPhone` (10 digits starting 6–9, optional +91/0 prefix), and sends `phone` with the signup request. `POST /api/auth/register` requires and validates it and stores it on the new User. Existing accounts are unaffected (the schema field stays optional). Browser-verified: empty number blocked client-side with "Enter your mobile number.", `+91 98765 43210` created a user with that phone, and a direct API call without `phone` returned 400 "Missing fields". Test account deleted. **Caveat:** Google OAuth sign-up still creates accounts in `lib/auth.js` without a phone; only the email/password registration form enforces it. 37 suites / 262 tests pass.

## 🗑️ Admin Delete User — 2026-12-02
Deletion works: a dependency-free test user was removed from the DB and audit-logged. The reported failure was a **silent rejection**: `DELETE /api/admin/users` intentionally refuses accounts with bookings or owned venues (409), but `UsersClient.handleDelete` ignored non-OK responses, so the modal just stayed open. It now reads `apiErrorMessage` and shows the reason inside the modal (e.g. "This account has 1 booking(s) on record. Block the user instead, or clear the bookings first."), and clears the error when a new target is chosen. Browser-verified both success and rejection paths. Temp accounts deleted. 37 suites / 262 tests pass.

## 🧹 Delete blocked by expired checkout holds — 2026-12-02
Finprez's single "booking" was a **PAYMENT_PENDING unpaid checkout hold** (₹1, created 14:06), not a real booking. `DELETE /api/admin/users` now runs `cleanupExpiredPayments()` before counting dependencies, so expired 15-minute holds clear themselves and no longer block deletion (local dev has no Vercel cron); the remaining-booking message now says "block the user instead" instead of the impossible "clear the bookings first". Browser-verified with a throwaway user that had a stale hold: Delete succeeded and removed the hold; Finprez's own hold was protected during the test and restored to its original timestamp. 37 suites / 262 tests pass.

## ⚠️ Still open (not code bugs — they need a decision or infra)

1. **Email verification is deliberately deferred (no code to remove).** Registration accepts any well-formed address; Google sign-in links to an existing account with the same email. The only verification flow that existed — vendor phone OTP — was removed along with its API routes, helper and model fields. `lib/email.js` now only sends password-reset emails.
2. ~~The Razorpay dashboard must point at `https://sportferry.com/api/payments/webhook`~~ — **verified done 2026-11-27.** The live Razorpay account has exactly one webhook, `https://sportferry.com/api/payments/webhook`, active, subscribed to `payment.captured` (plus the refund/order events). Signature verification verified locally against a production build: valid signature → 200 `{ok:true,ignored:…}`, malformed / wrong-secret / missing header → 400 `{"message":"Invalid signature."}`. The dashboard secret cannot be read back through the API, so confirm it matches `RAZORPAY_WEBHOOK_SECRET` in the Vercel env by hand.
3. **`tailwind-merge` is installed but Tailwind is not configured** (harmless dead dependency; removing it churns the lockfile).
4. ~~`/players` and `/tournaments` render sample data~~ — fixed 2026-12-02: `/players` reads real users from the DB; `/tournaments` was removed (it only ever rendered hardcoded sample data).
5. **Razorpay live key has no refund access (403 `Access is forbidden`).** This is dashboard/account configuration, not app code — enable Refunds for the live API key (or contact Razorpay support), then retry the three failed bookings from Admin → Refunds.

## 🗑️ Module removals — 2026-11-30
- Vendor Analytics + Customers were hidden from the sidebar and dashboard (their routes were left intact).
- Vendor Staff & Access was removed end to end: sidebar/mobile nav, `/vendor/staff` page + client, `/api/vendor/staff` routes, `models/StaffMember.js` and the `ensure-indexes` entry. The admin-only Staff & Roles module and the legacy `staffmembers` collection data were deliberately left alone; no database records were deleted.
- Vendor Game Status was removed end to end: sidebar/mobile nav, `/vendor/games` page + client and `/api/vendor/games`. `lib/gameStatus.js` and its tests stay because admin Games & Matching still use `groupGames`. Offline Booking and Block Turf were promoted to standalone pages.

## 🧪 Offline Booking page audit — 2026-11-30 (reproduced live)
- **OB1 — availability 500 when a booked slot also had an owner block 🔴→fixed.** `GET /api/venues/{id}/availability` built `turfs` as an object map for booked slots but as an array for blocks, then called `.find()` on the map. Reproduced with throwaway fixtures: booking + block on the same slot → **500**; after the fix → **200** with both turfs. `lib/blockedSlots.js` now owns `overlayBlockedTurfs`, which normalises either shape; regression test added.
- **OB2 — malformed venue id returned 500 🟡→fixed.** `POST /api/bookings` called `Venue.findById` before validating the id. Live probe: `venueId: 'not-an-id'` → **500**; now `isValidObjectId` guard → **400 "Invalid venue id."** Other probes (past date, duplicate slots, bad slot, wrong sport) already returned correct 400s.
- **OB3 — availability failures silently offered every slot 🟡→fixed.** The client fell back to `{}` on a failed availability fetch, which made all slots look empty. Now a visible alert is shown and booking is disabled until availability can be verified; simulated with an aborted network route.
- **Mobile form clipping 🟡→fixed.** The venue/date and customer/phone grids stayed two columns at 375px and clipped inputs. Added `OfflineBookingClient.module.css`: one column under 640px and 16px inputs for iOS Safari. Verified `scrollWidth === clientWidth === 375`.
- UI walkthrough with a throwaway vendor: page loaded, slot picker showed correct occupancy, one offline booking submitted **201**, success state showed the slot, and "Book another" refreshed availability to `1/24`. All temporary users, venues, turfs, bookings and blocks were deleted (counts 0).

## 💸 Refund retries — 2026-12-07
- **RF1 — disabled-key refunds kept on slow auto-retry 🟡→decision 2026-12-07.** Three cancelled bookings (₹7 total) had captured payments but `refundError: "Access is forbidden"`; Razorpay also returned 403 for `GET /payments/<id>/refunds` with the same live key, so refund access is disabled/restricted provider-side — the booking data and amounts are fine. `REFUNDS_DISABLED` deliberately keeps the 15m→24h slow retry schedule so the money refunds automatically as soon as Razorpay enables the account; a regression test now locks that behaviour in. Stale retry timestamps on the three records were cleared so the next read attempts immediately. No refund was created and no money moved during this diagnosis.

## 🧪 Money/auth/rate-limit audit — 2026-12-09 (all fixed)
- **B10 (money) — A refund retry could adopt another booking's refund 🔴→fixed.** `lib/refunds.js` used an amount-only fallback after the exact receipt failed; equal-priced bookings in one multi-slot order could be marked COMPLETED with a sibling's `refundId`. Only exact receipts are accepted now, and every created refund carries `notes.bookingId` from the actual booking `_id`. Regression test added.
- **B11 (money) — Refund webhooks could reconcile the wrong booking 🔴→fixed.** `refundUpdateForEvent` now prefers `notes.bookingId` and `refundId`, falling back to `paymentId` only when neither exists; the webhook uses `updateMany` so every matching booking is reconciled instead of an arbitrary first hit. Tests updated.
- **B12 — IP rate limits were spoofable 🟡→fixed.** `lib/rateLimit.js` no longer reads client-supplied `x-forwarded-for`; it uses platform-set `x-vercel-forwarded-for` / `x-real-ip` and buckets all other requests as `unknown`. Reproduced live before (7 spoofed IPs → 7×200) and after (spoofed IPs share one bucket and receive 429).
- **B13 — Stale `booking.save()` in player/admin game cancellation 🟡→fixed.** `/api/bookings/[id]` and `/api/admin/games` wrote whole pre-claim documents after `claimCancelled`; both now write only changed fields with `findByIdAndUpdate`.
- **B14 — Password reset token leaked in non-production 🟡→fixed.** `/api/auth/forgot-password` no longer returns `devResetUrl`; the page no longer renders it. Every branch is now the generic response or an explicit 503.
- **B15 — Cancellation refunds could be orphaned 🟡→fixed.** Player, admin booking, admin game and expired-hold cancellation paths now set `refundStatus: PENDING` in the same atomic claim that sets CANCELLED, so `runDueRefunds` retries any refund interrupted before the gateway result is persisted.
- **B16 — Whole-date blocks were released slot by slot 🟢→fixed.** `/vendor/block-turf` groups blocks per turf/date and releases all of them with one "Release whole date" action.
- **B17 — Whole-date blocks were never actually saved 🔴→fixed.** The block route treated `bookableStartTimes()` (an array of `"HH:mm"` strings) as `{ startTime, endTime }` objects, so every generated document lacked the required slot fields; Mongoose skipped them and the API still answered 201. Added `slotEndTime()` and mapped strings into real slot pairs. Reproduced live: POST 201 + GET 0 blocks before, POST 201 + GET 18 blocks after; all 18 probe rows deleted.

Verified: 47 suites / 309 tests pass, lint clean apart from pre-existing `<img>` warnings, fresh dev server serves `/`, `/forgot-password`, `/explore`, `/login` 200 and admin/vendor APIs 401 anonymously; Block Turf UI has no slot picker and states "whole turf for the full date". No live refund was executed during this audit.
