/**
 * Venue pricing helpers — pure, safe for client and server.
 *
 * A venue may run a percentage discount on its per-player hourly rate. The
 * server ALWAYS recomputes the payable amount from these helpers, so client
 * values can never affect what is charged.
 *
 * A venue can also price by day type and time of day: grouped four-hour bands
 * (PRICE_BANDS) override the day's 06–10 AM rate for slots starting in them.
 * `pricePerHour` mirrors the weekday 06–10 AM rate; any band left unset falls
 * back to that day's 06–10 AM rate.
 */

import { PRICE_BANDS } from './constants';
import { PLAYERS_PER_SIDE } from './capacity';
import { istDateToUTC, bookableStartTimes } from './ist';
import { rateWithOffers } from './offers';

export const MAX_DISCOUNT_PERCENT = 90;

/** A venue's discount, normalised to an integer 0–90. */
export function discountPercentOf(venue) {
  const d = Math.round(Number(venue?.discountPercent) || 0);
  return Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, d));
}

/** A price after a percent discount (rounded to the nearest rupee). */
export function discountedPrice(price, discountPercent) {
  const p = Number(price) || 0;
  const d = Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, Number(discountPercent) || 0));
  return Math.round((p * (100 - d)) / 100);
}

/** A venue's effective per-player hourly price (with its discount applied). */
export function venuePrice(venue) {
  return discountedPrice(venue?.pricePerHour, discountPercentOf(venue));
}

/** Normalise band rates from request input; blank/invalid values stay null. */
export function normalizePriceBands(input) {
  return Object.fromEntries(PRICE_BANDS.map((band) => {
    if (input?.[band.id] === null || input?.[band.id] === '' || input?.[band.id] === undefined) return [band.id, null];
    const n = Number(input[band.id]);
    return [band.id, Number.isFinite(n) && n >= 0 ? Math.round(n) : null];
  }));
}

/** The price band containing an IST "HH:mm" slot start, or null. */
export function priceBandIdFor(startTime) {
  if (startTime == null || !String(startTime).trim()) return null;
  const hour = Number(String(startTime).split(':')[0]);
  if (!Number.isFinite(hour)) return null;
  return PRICE_BANDS.find(b => (b.end > b.start
    ? hour >= b.start && hour < b.end
    : hour >= b.start || hour < b.end))?.id || null;
}

/** True when the IST calendar date falls on a weekend (Sat/Sun). */
export function isWeekend(dateISO) {
  const day = istDateToUTC(dateISO).getUTCDay();
  return day === 0 || day === 6;
}

/** The venue's undiscounted hourly rate for a date+slot (band > day type). */
export function baseHourlyRateFor(venue, dateISO, startTime) {
  const pricing = venue?.pricing || {};
  const baseBand = PRICE_BANDS[0].id;
  const weekday = Number(pricing.weekdayBands?.[baseBand] ?? venue?.pricePerHour) || 0;
  const weekend = Number(pricing.weekendBands?.[baseBand] ?? weekday) || 0;
  const weekendDay = isWeekend(dateISO);
  const bandId = priceBandIdFor(startTime);
  const bands = weekendDay ? pricing.weekendBands : pricing.weekdayBands;
  const bandRate = bandId ? Number(bands?.[bandId]) || 0 : 0;

  return bandRate > 0 ? bandRate : (weekendDay ? weekend : weekday);
}

/** The venue's effective hourly rate for a date+slot, discount applied. */
export function hourlyRateFor(venue, dateISO, startTime) {
  const rate = discountedPrice(baseHourlyRateFor(venue, dateISO, startTime), discountPercentOf(venue));
  return rateWithOffers(rate, venue?.offers, dateISO, startTime);
}

/**
 * Charge for a booking of `playersCount` on one turf-hour.
 *
 * The vendor's hourly rate is the price of a full 6-player side (e.g. ₹1200),
 * so a booking pays that rate pro-rated by its player count: ₹200/player,
 * ₹600 for 3, ₹1200 for 6, and ₹2400 for a full 12-player turf (two sides).
 */
export function priceForPlayers(venue, dateISO, startTime, playersCount) {
  const players = Math.max(1, Math.floor(Number(playersCount)) || 1);
  return Math.round((hourlyRateFor(venue, dateISO, startTime) * players) / PLAYERS_PER_SIDE);
}

export function displayPriceFor(venue, dateISO, startTime) {
  const starts = startTime ? [startTime] : bookableStartTimes();
  const finalPrice = Math.min(...starts.map(start => hourlyRateFor(venue, dateISO, start)));
  const basePrice = Math.min(...starts.map(start => baseHourlyRateFor(venue, dateISO, start)));
  const discountPct = basePrice > 0 ? Math.max(0, Math.round((1 - finalPrice / basePrice) * 100)) : 0;
  return { finalPrice, basePrice, discountPct };
}
