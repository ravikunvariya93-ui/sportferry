/**
 * Turf capacity model.
 *
 * One turf hosts one match at a time: 6 players per side (Team A / Team B).
 * A venue with N turfs can run N independent matches per 1-hour slot, so each
 * booking is assigned to a specific `turf` AND a `teamSide`.
 *
 * The slot auto-confirms once the turf holds CONFIRM_PLAYERS (8) players in
 * total, whatever the split — 8v0, 6v2, 4v4, 5v3 all confirm; 7v0 and 6v1 do not.
 *
 * A TEAM booking is a team match, not a seat fill:
 *  - a team owns its side — nothing else joins it,
 *  - the opponent on the opposite side must have the same size (3v3, 4v4 …),
 *  - a team always takes a clean side, never one shared with individuals.
 *
 * Pure module (no DB imports) — imported by the booking APIs and by the
 * booking UIs, so client and server run the exact same allocation.
 */

import { CLASSIFICATION_LIMITS } from './constants';

export const PLAYERS_PER_SIDE = 6;

/**
 * Minimum players on a turf before the slot auto-confirms. Deliberately higher
 * than a full side (6) — the "match found" moment needs a fuller turf, not just
 * one full side. Keep capacity (PLAYERS_PER_SIDE, 6/side × 2) separate from this
 * confirmation bar.
 */
export const CONFIRM_PLAYERS = 8;

export function turfCountOf(numberOfTurfs) {
  return Math.max(1, Math.floor(Number(numberOfTurfs)) || 1);
}

/** Total players a slot can hold across all turfs (6 per side × 2 sides × turfs). */
export function slotCapacityFor(numberOfTurfs) {
  return 2 * PLAYERS_PER_SIDE * turfCountOf(numberOfTurfs);
}

const turfOf = (b) => Math.max(1, Number(b.turf) || 1);
const sideOf = (b) => (b.teamSide === 2 ? 2 : 1);

/** Bookings on one side of a turf, plus the team that owns it (if any). */
function sideState(bookings, side) {
  const onSide = bookings.filter((b) => sideOf(b) === side);
  const team = onSide.find((b) => b.classification === 'TEAM') || null;
  return {
    count: onSide.reduce((s, b) => s + (Number(b.playersCount) || 0), 0),
    teamSize: team ? Number(team.playersCount) || 0 : null,
    clean: onSide.length === 0,
  };
}

/**
 * Sides of a turf a TEAM of `playersCount` may take, best first.
 * Empty when this turf cannot host a team of that size.
 */
function teamSideCandidates(bookings, playersCount) {
  const side1 = sideState(bookings, 1);
  const side2 = sideState(bookings, 2);

  // The opposite team: a team of the same size already waits on the other side.
  if (side1.teamSize === playersCount && side2.clean) return [2];
  if (side2.teamSize === playersCount && side1.clean) return [1];

  // A team of a different size owns the turf — only its own size may face it.
  if (side1.teamSize !== null || side2.teamSize !== null) return [];

  // No team here yet: take a clean side and leave the individuals where they are.
  if (side1.clean) return [1];
  if (side2.clean) return [2];
  return [];
}

/**
 * Sides of a turf an individual booking may take, best first.
 * A side is open while it holds no team and is not the side reserved for the
 * opposite team.
 */
function soloSideCandidates(bookings, playersCount) {
  const side1 = sideState(bookings, 1);
  const side2 = sideState(bookings, 2);

  const open = (side, opposite) =>
    side.teamSize === null &&
    !(side.clean && opposite.teamSize !== null) &&
    side.count + playersCount <= PLAYERS_PER_SIDE;

  const candidates = [];
  if (open(side2, side1) && side2.count > 0) candidates.push(2);
  if (open(side1, side2) && side1.count > 0) candidates.push(1);
  if (open(side1, side2) && !candidates.includes(1)) candidates.push(1);
  if (open(side2, side1) && !candidates.includes(2)) candidates.push(2);
  return candidates;
}

/**
 * Place a booking on the first turf that has room on a valid side.
 *
 * `preferredSide` (1 or 2) is a soft preference: it only breaks ties between
 * sides the booking could legally take. `preferredTurf` is strict — when given,
 * only that turf is considered and a taken/blocked turf is an error.
 *
 * @returns {{ turf: number, assignedSide: 1|2 } | { error: 'group-needs-empty'|'capacity-full'|'turf-unavailable' }}
 */
export function allocateBooking({ existingBookings, playersCount, classification, turfCount, preferredSide, preferredTurf, blockedTurfs }) {
  const turfs = turfCountOf(turfCount);
  const blocked = blockedTurfs instanceof Set ? blockedTurfs : new Set((blockedTurfs || []).map(Number));
  const requested = Number(preferredTurf);
  const hasPreferredTurf = preferredTurf !== undefined && preferredTurf !== null && preferredTurf !== ''
    && Number.isInteger(requested) && requested >= 1 && requested <= turfs;
  if (preferredTurf !== undefined && preferredTurf !== null && preferredTurf !== '' && !hasPreferredTurf) {
    return { error: 'turf-unavailable' };
  }
  const turfIds = hasPreferredTurf ? [requested] : Array.from({ length: turfs }, (_, i) => i + 1);

  if (classification === 'GROUP') {
    // A group match takes a whole turf — find an empty, unblocked one.
    for (const t of turfIds) {
      if (blocked.has(t)) continue;
      if (!existingBookings.some((b) => turfOf(b) === t)) return { turf: t, assignedSide: 1 };
    }
    return { error: hasPreferredTurf ? 'turf-unavailable' : 'group-needs-empty' };
  }

  const preferred = preferredSide === 2 ? 2 : preferredSide === 1 ? 1 : null;

  for (const t of turfIds) {
    if (blocked.has(t)) continue;
    const list = existingBookings.filter((b) => turfOf(b) === t);
    // A GROUP booking owns the whole turf — no side is open to anyone else.
    if (list.some((b) => b.classification === 'GROUP')) continue;
    const candidates = classification === 'TEAM'
      ? teamSideCandidates(list, playersCount)
      : soloSideCandidates(list, playersCount);
    if (candidates.length === 0) continue;
    const side = preferred && candidates.includes(preferred) ? preferred : candidates[0];
    return { turf: t, assignedSide: side };
  }

  return { error: hasPreferredTurf ? 'turf-unavailable' : 'capacity-full' };
}

/**
 * Rebuild the per-booking list of a slot from the availability API stats, so
 * clients can run the server's allocation locally.
 */
export function existingFromSlotStats(slotStat) {
  if (!slotStat || !Array.isArray(slotStat.turfs)) return [];
  const out = [];
  for (const ts of slotStat.turfs) {
    for (const r of ts.team1Slots || []) {
      out.push({ playersCount: r.count || 1, classification: r.type || 'SOLO', teamSide: 1, turf: ts.turf, playerNames: r.playerNames || [] });
    }
    for (const r of ts.team2Slots || []) {
      out.push({ playersCount: r.count || 1, classification: r.type || 'SOLO', teamSide: 2, turf: ts.turf, playerNames: r.playerNames || [] });
    }
  }
  return out;
}

/** Expand slot rosters into individual seats, carrying each player's name. */
export function expandSeatRoster(slotsArr = []) {
  const out = [];
  for (const r of slotsArr || []) {
    const n = Math.max(1, r?.count || 1);
    const names = Array.isArray(r?.playerNames) ? r.playerNames : [];
    for (let i = 0; i < n; i++) out.push({ ...r, seatName: names[i] || '' });
  }
  return out;
}

/**
 * Seats an individual booking could still take on one turf.
 *
 * A team owns its side, and the side opposite a team is reserved for the
 * opposing team — so those seats are not open. Advertising them would send a
 * player to a booking the server rejects with 409.
 */
export function openSeatsForTurf({ bookings, turf, blockedTurfs }) {
  const t = Math.max(1, Number(turf) || 1);
  const blocked = blockedTurfs instanceof Set ? blockedTurfs : new Set((blockedTurfs || []).map(Number));
  if (blocked.has(t)) return 0;

  const list = (bookings || []).filter((b) => turfOf(b) === t);
  // A GROUP booking uses the entire turf, so its other side is not open.
  if (list.some((b) => b.classification === 'GROUP')) return 0;
  const side1 = sideState(list, 1);
  const side2 = sideState(list, 2);

  const side1Open = !side1.teamSize && !(side1.clean && side2.teamSize !== null);
  const side2Open = !side2.teamSize && !(side2.clean && side1.teamSize !== null);
  let open = 0;
  if (side1Open) open += PLAYERS_PER_SIDE - side1.count;
  if (side2Open) open += PLAYERS_PER_SIDE - side2.count;
  return Math.max(0, open);
}

/** Seats an individual booking could still take across the whole slot. */
export function openSeatsFor({ bookings, turfCount, blockedTurfs }) {
  let open = 0;
  for (let t = 1; t <= turfCountOf(turfCount); t++) {
    open += openSeatsForTurf({ bookings, turf: t, blockedTurfs });
  }
  return Math.max(0, open);
}

/** Every legal booking shape, used to ask whether a slot can still take anyone. */
const BOOKING_CANDIDATES = Object.entries(CLASSIFICATION_LIMITS).flatMap(
  ([classification, [min, max]]) => Array.from(
    { length: max - min + 1 }, (_, i) => ({ classification, playersCount: min + i }),
  ),
);

/** True when at least one legal booking could still be placed in the slot. */
export function slotHasAvailability({ bookings = [], turfCount, blockedTurfs = [] } = {}) {
  return BOOKING_CANDIDATES.some(candidate => !allocateBooking({
    ...candidate,
    existingBookings: bookings,
    turfCount,
    blockedTurfs,
  }).error);
}

/**
 * A booking shape that joins players already on a turf, or null when a slot is
 * empty/full. Lets the home card open the bookable side of a partial match.
 */
export function joiningBookingFor({ bookings = [], turfCount, blockedTurfs = [] } = {}) {
  for (const candidate of BOOKING_CANDIDATES) {
    const allocation = allocateBooking({
      ...candidate,
      existingBookings: bookings,
      turfCount,
      blockedTurfs,
    });
    if (allocation.error) continue;
    if (bookings.some(b => turfOf(b) === allocation.turf)) {
      return {
        classification: candidate.classification,
        playersCount: candidate.playersCount,
        side: allocation.assignedSide,
        turf: allocation.turf,
      };
    }
  }
  return null;
}

/** Turf ids worth showing as tabs for a slot: data-bearing, plus the allocated fallback. */
export function turfTabsForSlot({ turfs = [], turfCount, allocatedTurf }) {
  const count = turfCountOf(turfCount);
  const ids = (turfs || [])
    .filter(t => (Number(t.total) || 0) > 0 || (Number(t.pending) || 0) > 0 || Boolean(t.blocked))
    .map(t => turfCountOf(t.turf))
    .filter(t => t >= 1 && t <= count);
  const fallback = turfCountOf(allocatedTurf || 1);
  return [...new Set([...ids, fallback])].sort((a, b) => a - b);
}

/**
 * Why a slot cannot take a booking, in words. Null when the slot holds no
 * team, i.e. the plain "full" case.
 */
export function blockReason(existingBookings, { playersCount, classification }) {
  const sizes = [...new Set(
    (existingBookings || [])
      .filter((b) => b.classification === 'TEAM')
      .map((b) => Number(b.playersCount) || 0),
  )].sort((a, b) => a - b);
  if (sizes.length === 0) return null;

  const label = sizes.length === 1
    ? `${sizes[0]}-player`
    : `${sizes.slice(0, -1).join(', ')} or ${sizes[sizes.length - 1]}-player`;
  if (classification === 'TEAM') {
    return `This slot is reserved for a ${label} team. Both teams must be the same size.`;
  }
  return `This slot is reserved for the opposing ${label} team.`;
}
