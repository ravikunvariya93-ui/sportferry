import { CLASSIFICATION_LIMITS } from './constants';
import { istDateToUTC } from './ist';

export function normalizeClassification(value, fallback = 'SOLO') {
  return Object.hasOwn(CLASSIFICATION_LIMITS, value) ? value : fallback;
}

export function normalizePlayersCount(value, fallback = 1) {
  const count = Math.floor(Number(value));
  return Number.isFinite(count) && count >= 1 ? count : fallback;
}

const playerName = (value) => {
  const raw = value && typeof value === 'object' ? value.name : value;
  return String(raw ?? '').trim().slice(0, 60);
};

/** Optional player names, padded to the booking's player count. */
export function normalizePlayerNames(input, playersCount, firstFallback = '') {
  const count = normalizePlayersCount(playersCount, 1);
  const entries = Array.isArray(input) ? input : [];
  const names = Array.from({ length: count }, (_, i) => playerName(entries[i]));
  if (count > 0 && !names[0]) names[0] = playerName(firstFallback);
  return names;
}

export function preferredTeamFromParams(params = {}) {
  const value = String(params.team ?? '').toLowerCase();
  return value === '2' || value === 'team2' ? 'team2' : 'team1';
}

/** Booking type and players restored from a shareable venue URL. */
export function bookingSelectionFromParams(params = {}) {
  const classification = normalizeClassification(String(params.type ?? '').toUpperCase());
  const [min, max] = CLASSIFICATION_LIMITS[classification];
  const requested = normalizePlayersCount(params.players, min);
  const playersCount = requested >= min && requested <= max ? requested : min;
  return { classification, playersCount };
}

export function classificationLimitError(classification, playersCount) {
  const limits = CLASSIFICATION_LIMITS[classification];
  if (!limits) return 'Invalid classification.';
  const [min, max] = limits;
  if (playersCount < min || playersCount > max) {
    return `${classification} bookings must have ${min}-${max} players.`;
  }
  return null;
}

export function bookingDateFor(dateISO) {
  return istDateToUTC(dateISO);
}
