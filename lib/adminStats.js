/**
 * Dashboard aggregates for the admin overview. Pure — no DB.
 */

import { IST_OFFSET_MS, dateToISTDateISO, formatDateDDMMYYYY } from './ist';
import { PLAYERS_PER_SIDE } from './capacity';

export { commissionOf } from './payouts';

/** Percentage of a venue's monthly player capacity that was actually used. */
export function fillRatePct(players, capacity) {
  const cap = Number(capacity) || 0;
  if (cap <= 0) return 0;
  return Math.min(100, Math.round(((Number(players) || 0) / cap) * 100));
}

/**
 * Rolling-window occupancy: players booked in the last `days` over the capacity
 * those (already past or current) days offered. Cancelled bookings are excluded.
 */
export function occupancyPct(bookings = [], turfCount = 0) {
  const turfs = Math.max(0, Number(turfCount) || 0);
  if (!turfs) return 0;
  const today = istDateKey(new Date());
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10);
  const players = bookings
    .filter(b => b.status !== 'CANCELLED' && b.date && istDateKey(b.date) >= from)
    .reduce((sum, b) => sum + (Number(b.playersCount) || 0), 0);
  return fillRatePct(players, turfs * (PLAYERS_PER_SIDE * 2) * 30);
}

/** Counts + percentages from aggregation rows: `{ classification, bookingType, count }`. */
export function breakdownFromCounts(rows = []) {
  let solo = 0, team = 0, group = 0, offline = 0;
  for (const row of rows) {
    const n = Number(row?.count) || 0;
    if (row?.bookingType === 'OFFLINE') { offline += n; continue; }
    if (row?.classification === 'GROUP') group += n;
    else if (row?.classification === 'TEAM') team += n;
    else solo += n;
  }
  const total = solo + team + group + offline;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  return {
    total,
    solo: { count: solo, pct: pct(solo) },
    team: { count: team, pct: pct(team) },
    group: { count: group, pct: pct(group) },
    offline: { count: offline, pct: pct(offline) },
  };
}

/** Counts + percentages of bookings by game type. */
export function bookingTypeBreakdown(bookings = []) {
  const counts = new Map();
  for (const b of bookings) {
    const key = `${b.classification || 'SOLO'}|${b.bookingType || 'ONLINE'}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return breakdownFromCounts([...counts.entries()].map(([key, count]) => {
    const [classification, bookingType] = key.split('|');
    return { classification, bookingType, count };
  }));
}

/** IST calendar day (YYYY-MM-DD) for a Date. */
export function istDateKey(date) {
  return dateToISTDateISO(date);
}

/** Build the trend array from pre-aggregated daily counts. */
export function dailyTrendFromCounts(counts = [], days = 30, now = new Date()) {
  const byDay = new Map(counts.map(c => [c.date, c]));
  const out = [];
  const nowIst = new Date(now.getTime() + IST_OFFSET_MS);
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(nowIst.getTime() - i * 86400000);
    const key = day.toISOString().slice(0, 10);
    const row = byDay.get(key) || { online: 0, offline: 0 };
    out.push({
      date: key,
      label: formatDateDDMMYYYY(key),
      online: Number(row.online) || 0,
      offline: Number(row.offline) || 0,
    });
  }
  return out;
}

/**
 * Last N IST days of online vs offline booking counts (by createdAt date).
 * IST, not UTC — a booking at 01:30 IST belongs to that IST day, not the
 * previous UTC one.
 */
export function dailyTrend(bookings = [], days = 30, now = new Date()) {
  const counts = new Map();
  for (const b of bookings) {
    if (!b.createdAt) continue;
    const key = istDateKey(b.createdAt);
    const row = counts.get(key) || { date: key, online: 0, offline: 0 };
    if (b.bookingType === 'OFFLINE') row.offline += 1;
    else row.online += 1;
    counts.set(key, row);
  }
  return dailyTrendFromCounts([...counts.values()], days, now);
}
