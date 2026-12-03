# RULES — read before editing

## Language & stack
- **JavaScript/JSX only.** No TypeScript. No `.ts`/`.tsx` files.
- **No Tailwind** — even though `tailwind-merge` and `clsx` are installed, there is no `tailwind.config`, no `postcss.config`, and zero `@tailwind` directives. Styling = `app/globals.css` variables + colocated `*.module.css`. `clsx` is fine for conditional classnames; `tailwind-merge` is currently unused.
- Don't add a framework/package unless the task requires it. Deps already present: mongoose, next-auth v5 beta, razorpay, @vercel/blob, framer-motion, lucide-react, bcryptjs, clsx, tailwind-merge.

## Running
- `npx next dev -p 3000` — **always** `-p 3000` (env has `PORT=0` → random port otherwise).
- **Exactly one dev server.** Two instances deadlock on `.next` (see FAILURES.md).
- First `GET /` takes 15–35s to compile; probe with `curl -m 60`, then `-m 10`.
- Verify with `npm test` (Jest, 15 tests) — must stay green.

## Correctness rules
1. **Middleware stays edge-safe**: `middleware.js` may import `lib/auth.config.js`, never `lib/auth.js` or anything touching mongoose.
2. **New API routes default to private** (middleware 401s). Public? add to the allowlist in `middleware.js` (keep `/api/auth`, `/api/cities`, venue GETs working).
3. **Role checks in two places** — middleware AND the handler (handlers are the source of truth; middleware alone was historically bypassed for direct API calls).
4. **Never do date/time math inline** — use `getISTDayRange`, `parseSlot`, `formatToAMPM` from `lib/booking-utils.js`, and `calculateRefund` from `lib/cancellationPolicy.js`.
5. **Capacity rules live in one place** (`lib/capacity.js` — `allocateBooking`, `PLAYERS_PER_SIDE`, `CONFIRM_PLAYERS`) and are called by both `app/api/bookings/route.js` and `app/api/payments/create-order/route.js`, plus the booking UIs. If you change 6/side, 12/slot, the team-match rule or the 8-player auto-confirm bar, change `lib/capacity.js` + `lib/booking-utils.js`'s `autoConfirmIfReady` — never a route's copy. **Never hardcode the confirm number in copy**: interpolate `CONFIRM_PLAYERS`, or the docs/UI drift from the runtime again (V18). Auto-confirm itself is gated by the admin toggle through `lib/platformSettings.js` → `autoConfirmEnabled()` (V19).
6. **Expired PENDING bookings are cancellations.** A `PENDING` booking whose slot start has passed can never fill, so it must become `CANCELLED` (admin cancellation, 100% refund, Razorpay refund executed) — use `releaseExpiredPendingBookings` from `lib/booking-utils.js`. Call it on any read path that lists or counts PENDING bookings; never derive a separate display-only status. There is no cron: the helper is bounded to 100 past-day rows per call and uses an atomic claim so concurrent reads cannot double-refund.
7. **Price and blocked slots have one source each.** Price every slot with `hourlyRateFor(venue, date, startTime)` (`lib/pricing.js`) — never a flat `pricePerHour`. It applies the matching four-hour band rate (when set) over weekend/weekday, then the venue discount and the best matching active `VendorOffer` via `rateWithOffers` (`lib/offers.js`). Both checkout and the venue preview must pass the venue's `offers`; never re-implement either in a route. Skip owner-blocked turfs by passing `blockedTurfs` (from `lib/blockedSlots.js`) into `allocateBooking`; never re-implement either in a route.
8. **Turf index = Turf.order.** A booking's `turf` is the venue's turf index (1..N), and `Venue.numberOfTurfs` is the cached Turf count. Keep `numberOfTurfs` in sync via `syncVenueTurfCount` and never renumber turfs once the venue has bookings.
9. **Payouts record, refunds execute.** A `PayoutBatch` only records that a vendor was paid (bank transfer is out of band) — vendor payable = confirmed earnings − 20% commission − settled `PayoutBatch`/`Withdrawal` amounts (`lib/payouts.js`). Refunds always go through `lib/refunds.js` → `executeRefund` (real Razorpay).
10. **Multi-write operations go through a mongoose session/transaction** (precedent: booking creation, payment verify). Don't insert partial state outside a transaction when the flow has money or capacity involved.
11. **Model exports** keep the `(mongoose.models.X || mongoose.model(...))` hot-reload guard.
12. **Don't hardcode secrets** or read `.env.local` values into scripts (secrets incident `d3fd994`). `scratch/` is gitignored — put debug scripts there.
13. **Reuse the shared helpers.** API responses/guards/params/claims come from `lib/apiResponse.js`, `apiGuards.js`, `apiParams.js`, `bookingClaims.js`; DTOs from `lib/serialize.js`; dates/slots from `lib/ist.js`; card prices from `displayPriceFor`; offers load through `lib/venueOffers.js`; nav active state from `lib/navConfig.js`; city listener from `useSelectedCity`; UI primitives from `components/ui/`. Don't reintroduce local copies.
14. **One helper per display concern.** Money → `formatINR`; dates/clocks → `formatBookingDate`/`formatTimeIST`/`formatDateTimeIST`; avatar initial → `initialsOf`; uppercase labels → `titleCase`; booking status colour/label → `statusStyle`; admin badge class → `adminBadgeClass(status, styles)`; slot-grid status → `lib/calendarStatus.STATUS_STYLES`; phone parsing/validation/normalization → `lib/phone.js` via `components/ui/PhoneInput.jsx` (India `+91` default, stored as `+<code><digits>`). Never write a raw `₹{}`, `.charAt(0).toUpperCase()`, a local STATUS_STYLES/STATUS_BADGE map, a hand-rolled phone regex/dial-code switch, or a hand-rolled title-case again.
15. **India-only display formatting.** Never use `toLocaleDateString`/`toLocaleTimeString` for user-facing dates: render dates with `formatBookingDate` (`DD-MM-YYYY`), clock times with `formatTimeIST` (`hh:mm A`), and date+time with `formatDateTimeIST` — all from `lib/ist.js`, always IST. The format strings and `IST_TIME_ZONE` live in `lib/constants.js`. Money is always rupees via `formatINR` and `CURRENCY_CODE`; there is no per-vendor timezone or currency setting.

## Styling rules
- Component styles in `Component.module.css`; reuse `:root` variables; green primary `#16a34a`.
- Mobile-first: check mobile breakpoint, `overflow-x` on body is intentional.
- Icons from `lucide-react`; keep pill-button shapes consistent.

## Testing
- Tests colocate as `components/**/*.test.jsx` (jsdom + Testing Library, `jest.setup.js`).
- New user-visible behavior in Header/LocationModal/booking flows should come with a test — these are the only 3 suites today; protect them.
- Run: `npm test` (~40s). Do not skip, weaken, or `.skip` tests to get green.

## Git
- Conventional commits (`feat:`/`fix:`/`security:`/`chore:`) — match `git log`.
- ⚠ Working tree has large **uncommitted redesign changes** — do not commit them unless asked; do not `git add -A`.
- Never push/deploy without explicit instruction.
