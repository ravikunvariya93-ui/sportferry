# API — `app/api/**/route.js`

All handlers: JS, `NextResponse.json`. Auth via `auth()` from `lib/auth.js` (JWT) unless allowlisted public in `middleware.js`. Errors logged with `[METHOD /api/...]` prefix.

## Public (middleware allowlist)
| Route | Methods | Notes |
|---|---|---|
| `/api/auth/*` | GET POST | NextAuth handlers + `/api/auth/register` POST (name/username/phone/password required; role PLAYER or explicitly VENDOR, never ADMIN; 409 on dup; bcrypt cost 10). Phone is validated against its dial code via `lib/phone.js` and stored normalized (`+919876543210`); legacy 10-digit Indian values stay valid. Google-created users get the same validated phone from the short-lived `sportferry_oauth_phone` cookie; a missing phone redirects to `/login?error=phone_required` before any user is created. |
| `/api/cities` | GET | `Venue.distinct('city')`, sorted; `[]` on error |
| `/api/venues/popularity` | GET | popularity-ranked venues; runs lazy payment cleanup |
| `/api/venues/{objectId}` | GET PATCH DELETE | detail. PATCH/DELETE are on the public *middleware* regex but the handler self-guards: `auth()` + owner-or-ADMIN check (verified 2026-10-08). GET is intentionally public |
| `/api/venues/{objectId}/availability` | GET | slots for a day; per-turf `team1Size`/`team2Size` = the team that owns that side (null if none). Names (`playerNames[]` on each roster item) and user ids are only returned to signed-in callers; anonymous visitors get generic "Booked" seats and counts. Owner-blocked turfs are flagged `blocked: true` on the turf entry |

## Authenticated (any logged-in user)
| Route | Methods | Body/notes |
|---|---|---|
| `/api/bookings` | POST | `{venueId, date, slots[], sport, classification, playersCount, preferredSide?, turf?}` (or `selections[]` for multi-slot). Validates: 1-hour slots inside 06:00–23:00, no past dates (IST), SOLO 1–2 / TEAM 4–6 / GROUP exactly 12 & empty slot. Transaction + per-slot lock; capacity 6/side → 409 when full. For OFFLINE, `turf` must be an integer within the venue's turf count (400 otherwise) and is enforced strictly — a busy/blocked turf returns 409 instead of auto-allocating elsewhere. `preferredSide` (1/2) is a soft tiebreak between legal sides. OFFLINE (vendor walk-in) only — online bookings go through `create-order` |
| `/api/bookings/{id}` | GET, PATCH | GET own booking; PATCH = cancel only: computes tier via `lib/cancellationPolicy`, sets `cancelledBy/At/Reason`, `refundPercent/Amount`, status CANCELLED, **executes the Razorpay refund** with a stable idempotent `receipt` and records `refundStatus` (NONE/PENDING/COMPLETED/FAILED), `refundId` and `refundError`. Any non-CANCELLED status is rejected; confirmation is automatic only |
| `/api/payments/create-order` | POST | `{venueId, date, slots[] | selections[], sport, ...}` → creates Razorpay order + PAYMENT_PENDING bookings in a transaction (20% commission, side assignment, groupId for multi-slot). `selections[]` cells accept `preferredSide` and optional `playerNames[]`; names are normalised server-side (trimmed, ≤60 chars, padded to `playersCount`, first falls back to the signed-in user's name) and stored on each booking. Validates the slot (1 hour, inside venue hours) and rejects past dates. Returns `{orderId, amount, currency, key_id, ...}`. 409 when the slot is full or being booked right now |
| `/api/payments/verify` | POST | `{razorpay_order_id, razorpay_payment_id, razorpay_signature}` → HMAC-SHA256(`order|payment`, KEY_SECRET) comparison → fetches the payment from Razorpay and requires `captured` + an amount that covers the booking → PAYMENT_PENDING→PENDING, then `autoConfirmIfReady` (8 players on the turf in total → CONFIRMED). Returns `bookingIds[]` + `confirmed` (true only if the turf actually confirmed) |
| `/api/profile` | PATCH | update own profile (name/phone/city etc.) |
| `/api/upload` | POST | multipart; VENDOR/ADMIN only; ≤5MB/file, image-only, max N files; → Vercel Blob `venues/{userId}/{ts}-{name}`; returns `{urls}` |

## VENDOR only
| Route | Methods | Notes |
|---|---|---|
| `/api/venues` | POST | register venue (owner = session.user.id); requires role VENDOR |
| `/api/vendor/withdrawals` | GET, POST | list own; request monthly (unique per vendor/month) |
| `/api/vendor/turfs` | GET, POST | list / add a turf-court for an owned venue (`?venueId=`); POST bumps `Venue.numberOfTurfs` |
| `/api/vendor/turfs/{id}` | PATCH, DELETE | edit fields; DELETE refused (409) once the venue has any booking, otherwise renumbers remaining turfs 1..N |
| `/api/vendor/venue/{id}` | PATCH | edit owned venue: name/city/area/address, `sportTypes`, `amenities`, `images`, `discountPercent`, `pricing`, `documents`. `pricePerHour` is kept = weekday 06–10 AM band rate |
| `/api/vendor/blocks` | GET, POST, DELETE | owner slot blocks: GET `?venueId&date`; POST `{venueId, turf, date, slot, reason, note}` (idempotent per turf+slot); DELETE `?id=` |
| `/api/vendor/calendar` | GET | `?venueId&date` → per-turf, per-slot day grid with statuses AVAILABLE/SOLO/TEAM/GROUP/OFFLINE/BLOCKED/TOURNAMENT (bookings + blocks + capacity) |
| `/api/vendor/onboarding` | POST | owner onboarding submit `{venueId?, venue, turfs[], bank}` → creates/updates venue (onboardingStatus PENDING), replaces turfs, saves bank details. Validation in `lib/onboarding.js` |

## ADMIN only (`/api/admin/*` — 403 in middleware + per-handler checks)
| Route | Methods | Notes |
|---|---|---|
| `/api/admin/stats` | GET | counts (users by role, vendors, venues, bookings) |
| `/api/admin/users` | GET, PATCH, DELETE | GET `?status=active|blocked&role&search` + per-user `gamesPlayed`/`totalSpend`; PATCH `{role}` or `{blocked}`; DELETE |
| `/api/admin/venues` | GET, PATCH, DELETE | Vendors list: `?status&counts=1` returns per-status `counts` + `turfs[]`/`ownerPhone`/`joinedOn`; PATCH `{venueId, onboardingStatus}` = approve/reject/suspend; DELETE |
| `/api/admin/vendors/{id}` | GET | Vendor (venue) detail: owner, turfs, performance (30d), withdrawals, recent activity, documents |
| `/api/admin/bookings` | GET, PATCH | GET tabs (`?tab=UPCOMING|ACTIVE|COMPLETED|CANCELLED` + counts) and `bookingRef`/`turf`/`sport`; PATCH = cancel/refund (100% when VENDOR/ADMIN-initiated) |
| `/api/admin/games` | GET, PATCH | Slot groups with fill + tabs Active/Filling/Confirmed; PATCH `{venueId,date,startTime,endTime,turf,action:'CANCEL'}` only — manual force-confirm was removed |
| `/api/admin/calendar` | GET | `?venueId&date` → day grid (`buildDayGrid`) for any venue |
| `/api/admin/payouts` | GET, POST, PATCH | GET KPIs + per-vendor payables (20% commission, minus settled batches/withdrawals) + batches; POST `{vendorIds, method, reference?}` creates PayoutBatches (MANUAL→COMPLETED with ref, AUTOMATED→PROCESSING); PATCH `{batchId, status}` |
| `/api/admin/refunds` | GET, POST | GET cancelled bookings by refund status + KPIs (`refundAttempts`, `refundNextAttemptAt`, `refundError`); POST `{bookingIds}` executes real Razorpay refunds via `executeRefund` (skips offline/zero/already-done). Failed retries are rescheduled automatically |
| `/api/admin/withdrawals` | GET, PATCH | vendor-requested monthly withdrawals: process PENDING→… |

## Public (no session)
| Route | Methods | Notes |
|---|---|---|
| `/api/payments/webhook` | POST | Signature-verified with `RAZORPAY_WEBHOOK_SECRET` (503 until configured). `payment.captured` confirms the order's bookings, or **refunds** the payment when the hold was already cleaned up. `refund.created`/`refund.processed`/`refund.failed` reconcile `refundStatus`/`refundId`/`refundError` from Razorpay (including dashboard-issued refunds); no money moves from the webhook |

## Pricing & blocked slots (added with the owner portal)
- Both booking routes price each slot with `lib/pricing.js` → `priceForPlayers(venue, date, startTime, playersCount)` = `hourlyRateFor(venue, date, startTime) × playersCount ÷ 6` (four-hour band rate > weekend > weekday, venue discount, then the best matching active `VendorOffer`). The vendor's hourly rate is for one 6-player side: ₹1200 → ₹200/player, 6 players ₹1200, 12 players ₹2400. Checkout and venue detail load active/vendor offers onto `venue.offers` before pricing.
- Both routes load the slot's blocked turfs (`lib/blockedSlots.js`) and pass them to `allocateBooking({ blockedTurfs })`, so a blocked turf is never assigned (409 when every turf is blocked).

## Additional routes (remaining mockups)
**Vendor-only:** `GET /api/vendor/bookings/{id}` (owner-guarded detail + roster + timeline) · `GET /api/vendor/payouts` (statement) · `GET/POST /api/vendor/{offers,tickets}` · `PATCH/DELETE /api/vendor/offers/{id}` · `GET/PATCH /api/vendor/settings`. The vendor `staff` UI, routes and `StaffMember` model were removed; the vendor `games` page/API were removed too. The admin `staff` module was removed too; admin `games` routes remain.
**Vendor approval:** `PATCH /api/admin/venues` `{venueId, onboardingStatus, note?}` — approve/reject stores `reviewNote` + `reviewedAt` and writes `venue.approve` / `venue.reject` / `venue.suspend` / `venue.reactivate` to the audit log.
**Admin-only:** `GET/POST /api/admin/offers` + `PATCH/DELETE /api/admin/offers/{id}` · `GET/PATCH /api/admin/tickets` · `GET/PATCH /api/admin/settings` · `POST /api/admin/vendors` (creates VENDOR + first venue) · `POST /api/admin/users` · `GET /api/admin/reports?type=bookings|revenue|venues` → CSV · `GET /api/admin/payouts?format=csv` and `/api/admin/refunds?format=csv` → CSV.
Shared pure helpers: `lib/gameStatus.js` (`groupGames` for admin Games & Matching; the vendor Game Status page/API were removed), `lib/offers.js` (normalizeOffer + rateWithOffers), `lib/cancelBooking.js` (applyCancellation used by admin bookings + games).

## Conventions
- Status codes: 400 validation · 401 unauthenticated · 403 wrong role · 404 missing · 409 conflict (capacity/dup) · 500 with generic message (details only to console).
- Money: Razorpay amounts in paisa (`×100`), currency INR.
- Dates in bodies: `YYYY-MM-DD` strings; converted via `getISTDayRange`; `date` stored UTC midnight.
- No rate limiting, no request schema validation library (manual checks), no OpenAPI spec.
