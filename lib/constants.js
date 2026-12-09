/** Platform commission (percent) deducted from every confirmed online booking. */
export const COMMISSION_PERCENT = 20;

/** India-only product: every date and time is displayed in Indian Standard Time. */
export const IST_TIME_ZONE = 'Asia/Kolkata';

/** India-only product: all money is in Indian rupees. */
export const CURRENCY_CODE = 'INR';

/** Public support/admin contact details shown across the app. */
export const SUPPORT_EMAIL = 'sportzrally.official@gmail.com';
export const SUPPORT_PHONE = '+91 7990443967';

/** Short-lived cookies carrying signup choices into the Google OAuth callback. */
export const OAUTH_ROLE_COOKIE = 'sportferry_oauth_role';
export const OAUTH_PHONE_COOKIE = 'sportferry_oauth_phone';
export const OAUTH_COOKIE_MAX_AGE = 900;

/** Canonical date format. Day and month are zero-padded. */
export const DATE_FORMAT = 'DD-MM-YYYY';

/** Canonical 12-hour clock format. */
export const TIME_FORMAT = 'hh:mm A';

/** Canonical date + time format used by every screen and export. */
export const DATE_TIME_FORMAT = `${DATE_FORMAT}, ${TIME_FORMAT}`;

/** Sports a venue/turf may offer. Mirrors the Venue.sportTypes enum. */
export const SPORT_TYPES = ['Box Cricket', 'Football', 'Tennis', 'Badminton', 'Basketball'];

export const CLASSIFICATION_LIMITS = { SOLO: [1, 2], TEAM: [4, 6], GROUP: [12, 12] };

/** Amenities offered in the owner onboarding wizard. */
export const AMENITIES = [
  'Parking',
  'Change Rooms',
  'Restrooms',
  'Showers',
  'Lockers',
  'Spectator Seating',
  'Cafe / Food',
  'Drinking Water',
  'AC Lounge',
  'Wi-Fi',
  'First Aid',
  'EV Charging',
];

/**
 * Four-hour price bands (IST, 24h). One grouped rate per day type covers all
 * 1-hour slots starting in the band. A band ending before it starts wraps past
 * midnight (22–02 covers 22:00, 23:00, 00:00 and 01:00 starts).
 */
export const PRICE_BANDS = [
  { id: '06-10', label: '06 AM - 10 AM', start: 6, end: 10 },
  { id: '10-14', label: '10 AM - 02 PM', start: 10, end: 14 },
  { id: '14-18', label: '02 PM - 06 PM', start: 14, end: 18 },
  { id: '18-22', label: '06 PM - 10 PM', start: 18, end: 22 },
  { id: '22-02', label: '10 PM - 02 AM', start: 22, end: 2 },
  { id: '02-06', label: '02 AM - 06 AM', start: 2, end: 6 },
];

/** Lifecycle of a venue as it goes through owner onboarding / admin approval. */
export const ONBOARDING_STATUSES = ['DRAFT', 'PENDING', 'DOCUMENTS', 'REVIEW', 'ACTIVE', 'SUSPENDED', 'REJECTED'];

/**
 * Filter for player-facing venue lists — only venues that are live. Venues that
 * predate the onboarding field (no `onboardingStatus`) count as ACTIVE.
 */
export const PUBLIC_VENUE_FILTER = { $or: [{ onboardingStatus: 'ACTIVE' }, { onboardingStatus: { $exists: false } }] };
