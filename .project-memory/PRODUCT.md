# PRODUCT — Sportferry

## Users & roles

| Role | Gets | Entry |
|---|---|---|
| PLAYER | Browse, book, pay, cancel, find players, profile | `/` (default landing) |
| VENDOR | Venue registration, bookings view, offline bookings, withdrawals, image uploads | redirected to `/vendor` at `/` |
| ADMIN | Stats, users, venues, bookings, withdrawal approvals | redirected to `/admin` at `/` |

## Player flows

### Booking (online)
1. Explore venue → `venue/[id]` → pick date + 1-hour slot(s), classification (SOLO/TEAM/GROUP), players count. For 2+ players, optional name inputs appear; the first is prefilled from the signed-in user's profile and all names are editable/blank-able.
2. `POST /api/payments/create-order` → creates Razorpay order + `PAYMENT_PENDING` bookings (one per slot; `groupId` if multi-slot).
3. Razorpay checkout → `POST /api/payments/verify` (HMAC signature **and** a captured payment) → bookings become `PENDING`. A Razorpay webhook does the same when the player closes the browser after paying.
4. When a turf reaches 8 players in total (any split — 8v0, 6v2, 4v4, 5v3 …), all bookings on that turf+slot auto-flip to `CONFIRMED` (the "match found" moment). The threshold is `CONFIRM_PLAYERS` in `lib/capacity.js`. Confirmation is automatic only; there is no manual vendor/admin approval.
5. Unpaid bookings auto-expire after 15 min (lazy cleanup on next order creation). The webhook refunds a payment whose hold expired.

**Booking rules enforced server-side:**
- SOLO: 1–2 players · TEAM: 4–6 players · GROUP: exactly 12 players and requires an empty slot
- 1-hour slots only · no past dates · side assignment team1→team2, 409 if full
- GROUP bookings are effectively "book the whole turf" (12 = both sides 6+6).

**Team bookings are team matches** (`lib/capacity.js`):
- A TEAM owns its side — once a team sits on a side, nothing else joins it.
- The opponent on the opposite side must be the same size (4v4, 5v5, 6v6). A 4-player team reserves the opposite side for a 4-player team; a 5-player team has to open another turf.
- A team always takes a clean side — it never shares a side with individuals.
- Individuals join the side that already holds individuals; a side opposite a team stays reserved for the opposing team.
- Booking UI mirrors the server allocator (`allocateBooking`), so the slot grid, the "TEAM ONLY"/"TEAM SIZE" notes and the seat preview always match what the server will do.
- The venue booking card has **view-only Turf tabs above the slot grid**: they list only turfs with bookings or an owner block (plus the allocated turf as fallback) and default to the allocator's turf. Slot buttons show joined players on the active turf only (`n/12`, not a slot-wide `n/24`). Switching tabs changes the displayed lineup and slot notes only — it never sends a turf preference, never sends a booking to the viewed turf, and never highlights "your seat" there. Changing date, slot, Booking Type or Players count resets the tab to the allocator's turf.
- Venue URLs are shareable: `date`, `slot`, `type` and `players` are restored from query params and kept in sync when Booking Type or Players count changes (values are validated against `CLASSIFICATION_LIMITS`). Only the first booking form is represented in the URL; extra added slots stay local.

**Total price** = `hourlyRateFor(venue, date, startTime) × playersCount ÷ 6` — the vendor's hourly rate is the price of one full 6-player side (₹1200 → ₹200/player). 6 players pay ₹1200; 12 players (two sides) pay ₹2400.

### Cancellation & refunds (`lib/cancellationPolicy.js`)
| Timing (player-initiated) | Refund |
|---|---|
| ≥24h before slot | 100% |
| 12–24h | 50% |
| <12h | 0% |
| After start | Not allowed |
| Vendor/ADMIN cancels | always 100% |
| OFFLINE booking | no monetary refund |

Refund = `Math.round(totalAmount × pct / 100)`; stored on the booking (`refundPercent`, `refundAmount`, `cancelledBy`, `cancellationReason` ≤500 chars).
The refund is **executed against Razorpay** (`lib/refunds.js`), and the booking records `refundStatus` (`NONE`/`PENDING`/`COMPLETED`/`FAILED`) plus the Razorpay `refundId` — the player is only told the money came back when it did.

### Finding players
`/players` — city filter + search over a static sample list (⚠ not yet API-backed). `/play-now` — games within 2 hours.

## Vendor flows (Ground Owner Portal)
The mockups in `instructions/` drive an expanded owner portal (light theme, 20% commission). Sidebar: Dashboard · Calendar · Bookings · Offline Booking · Grounds & Courts · Pricing & Rules · Block Turf · Payouts & Settlements · Settings. Analytics and Customers are no longer surfaced in the sidebar or on the dashboard; their routes remain reachable by URL but are not part of the vendor navigation. The vendor Staff & Access module was removed entirely (nav, `/vendor/staff`, `/api/vendor/staff`, `StaffMember` model), as was the vendor Game Status module (`/vendor/games` page + `/api/vendor/games`); admin Games & Matching remains separate. (Promotions shown as "coming soon".) The admin Staff module was removed as well.

- **Dashboard** (`/vendor`): KPIs (Confirmed Online, Confirmed Offline, Pending Bookings, Total Bookings, Players, Net Earnings after commission, Occupancy), quick actions and collapsible vendor guidelines; each booking KPI links to the bookings table with the matching status/type filter. The former 14-day bookings trend / booking-source charts were removed with the Analytics module.
- **Onboarding** (public `/list-your-ground` → `/register?role=VENDOR` → `/vendor/onboarding`): a 5-step wizard (Account + venue/turfs + amenities + documents/payout + review) submitted via `POST /api/vendor/onboarding` (`lib/onboarding.js` validates). New venues are created with `onboardingStatus: PENDING`; an admin approves them from `/admin/venues` (PATCH `onboardingStatus`). The Documents step is optional — all three proof uploads can be skipped and the venue can still be submitted for approval. A vendor with no venue is redirected to the wizard.
- **Grounds & Courts** (`/vendor/grounds`): add/edit/delete a venue (existing `VenueModal`) and its **Turf** records (`/api/vendor/turfs`). Deleting a turf is blocked once the venue has bookings.
- **Pricing & Rules** (`/vendor/pricing`): per-venue `pricing { weekdayBands, weekendBands }` + discount (six grouped four-hour rates — 06–10, 10–14, 14–18, 18–22, 22–02, 02–06 — one value per band covering its 1-hour slots; changing 06–10 fills the other five, which stay editable; 02–06 is stored but not currently bookable) (`PATCH /api/vendor/venue/{id}`). Recurring / Special Offers tabs are placeholders.
- **Calendar** (`/vendor/calendar`): a day grid of per-turf slots colour-coded AVAILABLE / SOLO / TEAM / GROUP / OFFLINE / BLOCKED / TOURNAMENT, from bookings + owner blocks (`/api/vendor/calendar`). Offline Booking and Block Turf are separate sidebar pages; the Calendar page has no action buttons.
- **Offline Booking** (`/vendor/offline-booking`): standalone Operations page with venue/date, walk-in customer, sport and multi-slot picker, posting `bookingType: OFFLINE` to `POST /api/bookings`; every offline booking reserves a whole turf (`GROUP`, 12 players) — the API rejects partial categories/counts. It replaced the old `?offline=1` calendar modal. A **Turf / Court** picker chooses one turf for all selected slots; slots where that turf is busy or owner-blocked are disabled and the API enforces the same turf (409 if it became busy before submission). Availability failures surface an alert and disable submission, the form stacks to one column on phones, and the 20 most recent offline bookings are listed below the form with status and a details link.
- **Block Turf** (`/vendor/block-turf`): standalone Venue Setup page with a venue/turf/date form, reason chips and optional note, posting to `/api/vendor/blocks`; the API writes all 18 bookable slots for that turf and date and refuses if any booking already exists there. It replaced the old `?block=1` calendar modal.
- **Offline bookings**: walk-in, no `user`, no payment — a whole turf is blocked out of online capacity, including blocked turfs.
- **Payouts**: request monthly withdrawal (unique one-per-vendor-per-month). PENDING → PROCESSING → COMPLETED/REJECTED. Net = amount − 20% commission.
- **Turfs vs capacity**: `Venue.numberOfTurfs` is the cached count of Turf rows, so `lib/capacity.js` still allocates by the integer `turf` index (1..N); no capacity math changed.

## Admin flows (Admin Portal)
`/api/admin/*` (ADMIN-only, enforced in middleware **and** in each handler). The portal (light theme, 20% commission) has a 13-item sidebar:
Dashboard · Vendors (Ground Owners) · Users (Players) · Bookings · Games & Matching · Calendar (All Venues) · Payouts & Settlements · Refunds · Promotions & Offers · Reports & Analytics · Support & Tickets · Settings.

| Section | What it does |
|---|---|
| Dashboard | KPIs (Total Bookings, Total Players = registered `PLAYER` users, Gross Booking Value, Commission 20%), 30-day online/offline trend, bookings-by-type donut, platform overview + quick actions |
| Vendors | Venue list with All/Pending/Active/Suspended/Rejected tabs; approve/reject/suspend; Export; **Vendor Details** page (info, turfs, pricing, documents, payouts, activity) |
| Users | Player accounts with Active/Blocked tabs, games played + total spend, role change, **block/unblock** (a blocked account cannot sign in), delete |
| Bookings | All plus four disjoint tabs (`lib/bookingTabs.js`): Active = slot covering the current IST minute, Upcoming = slot starts later, Completed = slot has ended (CONFIRMED), Cancelled = CANCELLED; `PAYMENT_PENDING` is excluded. Per-booking ref (`SF…`), Online/Offline badge (walk-ins show ₹0 because offline blocks record no payment), turf, sport, team; filters + Export |
| Games & Matching | Slot fill across venues; tabs Active/Filling/Confirmed; cancel a game (manual force-confirm removed) |
| Calendar (All Venues) | Read-only day grid for any venue (reuses the vendor calendar builder + status legend) |
| Payouts & Settlements | Per-vendor payables (confirmed bookings − 20% commission − already-settled) + bulk settlement that records a `PayoutBatch` (Manual = mark paid with ref; Automated = PROCESSING). Bank transfer is out of band |
| Refunds | Cancelled bookings by refund status; bulk refund executes **real** Razorpay refunds (`lib/refunds.js`) |
| Promotions / Reports / Support / Settings | Placeholder "coming soon" pages |

Admin can still cancel bookings (100% refund path) and process the vendor-requested monthly withdrawals (`/admin/withdrawals`), which stay separate from bulk settlements.

## Money math
- Platform commission **20%** of each booking's `totalAmount` (`hourlyRateFor × playersCount ÷ 6`), captured per booking at creation.
- Razorpay amounts in paisa (`amount * 100`), currency INR.
- Settlement: player pays full → vendor earns → monthly withdrawal or admin bulk payout, minus commission.

## Remaining mockup screens (all built)
- **Owner:** Booking Details & Check-in (timeline + player roster + check-in), Payouts Statement, Revenue/Occupancy Analytics and repeat-customer directory (routes retained but hidden from sidebar/dashboard), Settings (General/Notifications/Platform Rules/Support), Recurring & Special Offers, Week/Month calendar.
- **Admin:** Promotions & Offers, Reports & Analytics + CSV downloads, Support & Tickets (status/reply), Settings (booking-rule + automation toggles; 20% commission read-only), Add Vendor/User, Settlement & Refund CSV reports.
- **Player:** light-theme hero + Solo/Team/Group cards + Booking Rules strip (team needs equal opposing side, solo confirms at 6, group takes the whole turf); Upcoming Games and Top Venues retained.
- The staff directory modules (vendor and admin) were removed; admin access is a real `User.role === 'ADMIN'` account. Phone/email verification is deferred; `RESEND_API_KEY` is only used for password-reset emails.

## Non-implemented (sample/static today)
Tournaments, player directory, "tonight's games" (component deleted in working tree), Explore extras. Treat as UI prototypes.
