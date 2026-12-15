# UI / UX

## /register â€” premium redesign (2026-11-27)

**Layout: stacked, image section first, form section below â€” at every width** (changed from the original side-by-side on the owner's screenshot reference). The page is a single column: a 220px hero band (brand mark top-left, eyebrow + headline + sub-line bottom-left, venue photo behind) followed by the form panel (640px max, centred).

Rebuilt as a navy photo band + white form card (`app/register/page.jsx`, `app/register/register.module.css`).

- **Theme is scoped**: the navy/lime palette lives as CSS custom properties on the page's `.page` class. The rest of the app keeps the light theme and global tokens â€” nothing global changed.
- **Photography**: `next/image` with a football-on-turf Unsplash shot (hosts already allow-listed in `next.config.mjs` `images.remotePatterns`).
- **Palette**: `--navy-950 #060b15`, `--navy-900 #0a1322`, `--lime #c8f31d`, `--lime-strong #b7e000`; white surfaces; existing `Outfit` font.
- **Role cards**: real `<input type="radio">` inside a `<label>` (native keyboard + screen-reader semantics), check badge, icon tile that inverts on selection, 3 bullets per role.
- **Form**: inline validation mirroring `lib/validation.js` (username regex, password â‰¥ 8, email), shown on blur or after submit; `aria-invalid` + `aria-describedby`; password show/hide; 4-bar strength meter with `aria-live` label; spinner + disabled state preventing double submit; success state before redirect.
- **Google**: CTA text follows the selected role. On `/register`, clicking it opens a mobile-number prompt (shared `components/Auth/GooglePhonePrompt.jsx`) with a country-code selector (`components/ui/PhoneInput.jsx`, India `+91` default); only after a valid number for the selected country is entered are `sportferry_oauth_role` + short-lived `sportferry_oauth_phone` written and `signIn('google')` called. On `/login`, Google starts immediately; the prompt opens only when Google returns `?error=phone_required` (a brand-new account), so existing accounts are never asked again. New Google accounts always get that phone; existing same-email accounts keep their current number. The same selector is used on the email form, profile and vendor onboarding.
- **Breakpoints**: â‰¤1024px stacks the photo above the form (photo trimmed to a 250px band, perks/eyebrow hidden); â‰¤560px single-column role cards, 16px inputs (no iOS zoom), tighter padding; `prefers-reduced-motion` honoured.
- **Verified**: desktop 1440 / tablet 834 / mobile 390 screenshots; no horizontal overflow (scrollWidth 390 = clientWidth 390); Player flow â†’ `/`, Ground Owner flow â†’ `/vendor/onboarding`; Google redirect URI correct for both roles; validation + reveal states exercised; throwaway accounts deleted.

### Fixes from the post-implementation review
- **WCAG AA failures fixed** (measured with a luminance script in the browser): the lime eyebrow was **1.54:1** on white and the trust note **2.65:1**. Now `#4d5f04` (7.1:1) and `#5d6b81` (5.4:1). All remaining body text measures 5.4:1 or better.
- **Removed an unlabeled `<fieldset>`** that wrapped the form â€” a fieldset without a `<legend>` hurts screen-reader output. Inputs are disabled during submit by state, not by the fieldset.
- **`aria-describedby` no longer dangles**: the password field pointed at `#reg-password-strength` before the meter existed; the reference is now conditional on `password`.
- **Image `alt` corrected** â€” the photo is daylight, not "at night".
- **Keyboard-only focus ring** on role cards (`:has(.roleInput:focus-visible)`) â€” `:focus-within` also fired after a mouse click.
- **Hover lift gated** behind `@media (hover: hover) and (pointer: fine)` so touch taps don't leave a card stuck in its hover state.

### Tooling trap worth remembering
`npm run build` and `next dev` share `.next`. Running a production build **while the dev server is up** leaves the dev server serving chunk URLs that 404 (the page renders unstyled â€” default grey buttons, 13px text). If the dev page suddenly looks unstyled, check `/_next/static/css/...` for a 404 and restart `next dev`; do not chase a CSS bug.

### Mobile optimisation (2026-11-27)
Measured at 390Ã—844 before/after:

| Metric | Before | After |
|---|---|---|
| Page height | 1861px (2.2 screens) | 1602px (1.9 screens) |
| Hero band | 190px | 124px |
| Role cards | stacked, 259px | 2-up, 111px |
| Fields visible before scrolling | 1 | 3 |
| Submit button | static, 1184px down | sticky above the nav |

- Role cards go **2-up** on phones (descriptions kept; bullets hidden), so both options are visible without scrolling.
- Hero collapses to a 124px banner; the sub-headline is dropped on mobile as it duplicates the form copy. `â‰¤360px` drops card descriptions too.
- Submit becomes `position: sticky` at `bottom: calc(70px + safe-area + 10px)` â€” the fixed `MobileNav` is exactly 70px, so the button sits clear of it while scrolling. The form panel gets 64px bottom padding so terms/sign-in don't hide under the sticky button.
- On a short viewport (`max-height: 560px`, i.e. the on-screen keyboard is open) the sticky is disabled â€” otherwise it would cover the field being typed into. Verified: `position` flips to `static` and the focused password field stays in view.
- `scroll-padding-top/bottom` on the page keeps focused inputs clear of the fixed header and nav.
- **The city-picker no longer auto-opens on `/register`, `/login`, `/forgot-password`, `/reset-password`** (`SUPPRESS_ON` in `components/LocationModal/LocationModal.jsx`). It used to fire 600ms after load and covered the entire mobile form; a city is not needed to create an account.
- Verified: no horizontal overflow at 360/390/834; mobile Player and Ground Owner registration both reach their destinations; 32 suites / 217 tests pass; lint clean.

### Vendor wizard documents are optional (2026-12-15)
Owner decision reverses VA5: the Documents step no longer blocks Review. All three proof uploads are labelled `(optional)` and a short note says a venue can be submitted without them; uploads still flow into `venue.documents` when provided. No API/model change — `normalizeOnboarding` already defaulted every proof URL to `''` and `POST /api/vendor/onboarding` accepted that. Pricing validation stays on the Venue & Turfs step.

### Register New Venue â€” turf size (2026-11-28)
The `VenueModal` (`Register New Venue` / `Edit Venue`) now collects **Turf / Court Size (Length Ã— Width)** with a Feet/Metres unit. One size applies to every turf at the venue; it prefills from the first turf when editing and can still be refined per turf later in Grounds & Courts.
- `POST /api/venues` now creates real `Turf` documents (one per `numberOfTurfs`) with that size, so capacity and Grounds & Courts stay in sync instead of relying on `Venue.numberOfTurfs` alone.
- `PATCH /api/venues/[id]` updates all existing turfs' sizes and creates any missing Turf docs for legacy venues. Callers that omit `size` leave existing sizes untouched.
- `normalizeTurfSize` in `lib/turfs.js` is the shared parser (also used by `POST /api/vendor/turfs`).
- Verified live with a throwaway vendor: 2 turfs created at 80Ã—40 Feet, both changed to 100Ã—50 Metres on edit, and a submission without size returns 400. Fixtures deleted.

### Offline booking â€” multiple slots (2026-11-28)
`OfflineBookingClient` (the Offline Booking page) now offers a multi-select slot picker: buttons toggle with `aria-pressed`, the header shows the selected count, and a "Selected slots" panel lists each slot with its assigned turf and a Remove action. Changing venue/date/category/player count clears the selection because the allocation preview changes. It submits `slots[]` to `POST /api/bookings`, which already groups them with one `groupId` and runs per-slot allocation in one transaction. The success screen lists all booked slots.
- Fixed a real defect found during verification: duplicate slots in one request were accepted and allocated twice; the API now rejects them with 400 `Duplicate slots are not allowed in one booking.`
- Verified live: API booking of 3 slots returned 201 / `slotsBooked: 3` with 3 CONFIRMED bookings sharing one group; the same through the UI produced 3 bookings at 17:00/18:00/19:00; duplicate slots returned 400. All throwaway records deleted.

### Offline booking — turf selection (2026-12-15)
`OfflineBookingClient` now has a **Turf / Court** picker sourced from the venue's Turf records (legacy venues fall back to `Turf 1..N`). One selection applies to every chosen slot: the slot grid shows that turf's occupancy, disables slots where it is busy or owner-blocked (`TURF BUSY` / `BLOCKED`), and clears the selection when the turf changes. The form posts `turf` alongside `slots[]`; `lib/capacity.allocateBooking` accepts strict `preferredTurf` so `POST /api/bookings` never silently falls back to another turf. Verified with unit tests and a browser pass at 390px.

### Vendor bookings filters (2026-11-28)
`VendorBookingsTable` now has status tabs (All/Confirmed/Pending/Cancelled with live counts) plus search (customer, venue, date, slot, category, status), venue, date-from/date-to, booking type and category filters, with a Clear filters action. Filtering is client-side over the bookings already loaded by `loadVendorData`; `lib/vendorData.js` now also exposes `dateISO` (IST calendar day) and `startTime` so date filters don't depend on display strings. Local booking state syncs when `router.refresh()` supplies new props. Tests cover each filter and combinations. Verified in the browser with three throwaway bookings: status/search/venue/type/category/date filters each narrowed to the expected row(s), Clear restored all three; fixtures deleted.

### Distance from user location â€” game cards and venue page (2026-12-10)
`TonightsGames` and the individual venue page (hero address + Location card) now append the distance to the address line (`Budhel, Bhavnagar Â· ~289 m away`). Both call `distanceLabelFor` from `lib/geo.js`, which combines the haversine calculation with a marked city-centre fallback (`~`) for venues whose pin was never set. `lib/location.js` caches the browser's coordinates in `sportferry_user_coords` (reused by LocationModal's "Detect My Location"). No coordinate â†’ no distance text. `hasCoords` now rejects `{ lat: null, lng: null }` instead of treating null as 0/0. First client render keeps the server markup and fills the distance in an effect, so there is no hydration mismatch. Verified in the browser with seeded coordinates: 289 m approximate for the pin-less Budhel venue, 30.5 km exact for the pinned Sagwadi venue; console clean.

### Distance links open directions (2026-12-15)
On the venue page the distance text (hero and Location card) is now a Google Maps directions link when the venue has an exact pin; `mapsDirectionsUrl` accepts the browser's coordinates as `origin`, so Maps starts from the player's location instead of asking again. Approximate city-centre distances stay plain text rather than sending players to the wrong spot. The existing "Get Directions" button uses the same origin-aware URL.

### Booked player names in the lineup (2026-12-15)
The venue lineup seats now show each booked player's first name (full name on hover) instead of only the booking owner's initials. `GET /api/venues/{id}/availability` includes `playerNames` only for signed-in callers — anonymous visitors still see counts and generic "Booked" seats, and walk-in customer names are never exposed. `expandSeatRoster` maps names to seats; GROUP bookings split their 12 names six per side.

### Optional player names on booking (2026-12-15)
When the booking's player count is 2+ (SOLO 2, TEAM, GROUP), the venue booking form shows one optional name input per player. The first is prefilled from `session.user.name` and remains editable; blank names are allowed. `normalizePlayerNames` pads names to `playersCount` server-side and the list is stored as `Booking.playerNames` — never in the venue URL. Names appear on the e-ticket, vendor booking detail, and admin bookings row/CSV; existing bookings without the field remain unchanged.

### Join Game opens the partial slot (2026-12-15)
When an Upcoming Games slot already has bookings, `joiningBookingFor` (`lib/capacity.js`) picks the legal booking that can join them (e.g. a waiting team of 4 is joined by another TEAM 4 on the opposite side). The card URL now carries `date`, `slot`, `type`, `players` and `team`, and the venue page restores all five — including the preferred side — so the player lands on that specific partial slot. Empty slots keep the default SOLO 1 selection.

### Upcoming Games hides fully booked slots (2026-12-15)
Home game cards now omit slots with no legal booking left. `slotHasAvailability` (`lib/capacity.js`) tries every legal classification/player count against the slot's existing bookings, so a 4v4 (or 6v6) match is hidden even though `12 − players` is still positive — both sides belong to equal teams. A one-sided team remains visible because an equal opponent can still join. This refines the earlier neutral-vacancy display; a venue with no joinable slot in the next 24 hours drops out and the honest empty state renders.

### Turf size on public cards and venue page (2026-12-15)
Homepage cards (both "Upcoming Games Near You" and "Top Rated Venues") and the individual venue page hero now show the turf dimensions, e.g. `80 × 40 ft`. The value comes from the venue's `Turf` documents — one size is the norm, but distinct sizes are joined with ` / `. `lib/turfSize.js` owns the label (`Feet` → `ft`, `Metres` → `m`) and summary; the home cache and venue page attach `turfSize` as a plain string, so no ObjectId crosses the server/client boundary. Turf create/update/delete routes now `revalidateTag('public-venues')`, so a size edit refreshes the cached cards instead of waiting for the 60s TTL.

### Admin bookings redesign (2026-12-10)
`/admin/bookings` was rebuilt as a flat booking ledger in `app/admin/bookings/BookingsClient.jsx` with a page-only `bookings.module.css`: a status scoreboard rail (counts on the active underline), a two-row filter deck with labelled fields, and a full-width table that keeps every field visible instead of hiding columns at narrow widths. On phones the table becomes labelled stacked rows. Query params, filters, export and pagination are unchanged. The tabs were later made mutually exclusive via lib/bookingTabs.js (Active = current IST slot, Upcoming = later slot, Completed = ended slot, Cancelled = cancelled); see PRODUCT.md. Type badges and active-count colours were darkened to pass axe colour-contrast, and the shared mobile menu button gained an accessible name. Remaining axe findings (duplicate `main`, viewport meta) belong to the outer layout, not this page.

## Design system
- **Font:** Outfit (Google Fonts, `@import` in `globals.css`, weights 300â€“700).
- **Brand logo:** `public/logo-full.png` is the complete transparent symbol + two-line `SPORT FERRY` wordmark cropped from `instructions/sport ferry v.2.pdf`. Every visible brand slot uses it — public and admin/vendor sidebars, footer, auth screens, e-ticket header — instead of the mark-only icon plus an Outfit text approximation. `app-icon-192.png`, `app-icon-512.png` and `app-icon.png` are square green-framed renders of the same asset and back the PWA manifest / apple-touch icon.
- **Tokens** (CSS variables in `app/globals.css` `:root`):

| Token | Value | Use |
|---|---|---|
| `--primary` / `--accent` | `#16a34a` / `#22c55e` | green CTA, brand |
| `--primary-hover` | `#15803d` | hover |
| `--background` | `#f8fafc` | page bg |
| `--foreground` | `#0f172a` | text |
| `--muted` | `#475569` | secondary text |
| `--card-bg` / `--glass-bg` | `#fff` / `rgba(255,255,255,.9)` | cards, glass bars |
| `--sidebar-width` | `260px` | desktop rail |

Theme color `#16a34a` is also the PWA `themeColor`.

## Layout model
- **Mobile-first** (primary target is phones): `MobileHeader` top bar (logo, location pill with city selector, avatar) + `MobileNav` bottom tab bar (Home / Explore / Bookings / Profile).
- **Desktop (â‰¥ ~900px):** fixed `Sidebar` (260px, role-based items: admin/vendor links appear by role) + content area. `Footer` at bottom.
- `html, body { overflow-x: hidden }` â€” layout relies on it; watch for horizontal-overflow regressions.
- Homepage hero: dark stadium image with overlay headline "DON'T HAVE A TEAM? NO PROBLEM." (green accent), primary CTA "Find a Ground", secondary "Create a Game"; below it 4 quick-action cards (Play Now / Book Ground / Find Players / Tournaments).

## Component conventions
- One folder per component: `Name.jsx` + `Name.module.css`; import as `import styles from './X.module.css'`.
- Class names kebab-case; conditional classes via `clsx` (used in `Sidebar`, `MobileNav`).
- Native form controls use `color-scheme: light` from `:root`, with explicit `var(--foreground)` text on `input`/`select`/`textarea` and `var(--secondary)` option backgrounds — device dark mode must not render white text on the light UI.
- Icons: `lucide-react` everywhere (consistent stroke icons).
- Motion: `framer-motion` available; used sparingly (entrance animations).
- Buttons: pill-shaped (large radius), primary = green fill, secondary = white fill with border.

## City / location UX (cross-cutting)
- Two sources of truth: **localStorage** (top-bar pill & modal, anonymous users) and **Mongo user.city** (signed-in users). `app/layout.js` fetches the DB city and passes it down; `CitySync` keeps localStorage in sync. Changing location UX must respect both (see `components/Header/CitySync.jsx` + its test).

## Pages & client components
Server page â†’ client island pattern: `app/bookings/page.jsx` (server) renders `BookingsClient.jsx` ('use client'). Same for play-now, players, profile, admin overview.

## Accessibility / i18n notes
- No i18n; English only, INR/IST formatting â€” dates always `DD-MM-YYYY`, clocks `hh:mm A IST`, no timezone or currency selector.
- âš  No systematic a11y pass (no aria audit); modals/tests exist for LocationModal only.
