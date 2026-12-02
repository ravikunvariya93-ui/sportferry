import BlockedSlot from '@/models/BlockedSlot';
import { istDateToUTC } from './ist';

/** Set of turf indexes covered by a list of BlockedSlot rows. */
export function turfSetFromBlocks(rows) {
  return new Set((rows || []).map((r) => Number(r.turf)));
}

/** Turf indexes blocked for one venue + date + slot. */
export async function blockedTurfsInSlot(venueId, dateISO, startTime, endTime, session) {
  const query = BlockedSlot.find({
    venue: venueId,
    date: istDateToUTC(dateISO),
    startTime,
    endTime,
  }).select('turf').lean();
  if (session) query.session(session);
  const rows = await query;
  return turfSetFromBlocks(rows);
}

/** True when the given turf is blocked for that venue + date + slot. */
export async function isTurfBlocked(venueId, dateISO, startTime, endTime, turf, session) {
  const blocked = await blockedTurfsInSlot(venueId, dateISO, startTime, endTime, session);
  return blocked.has(Number(turf));
}

/** All blocks for a venue on a date (for the vendor calendar). */
export async function blocksForDate(venueId, dateISO) {
  return BlockedSlot.find({ venue: venueId, date: istDateToUTC(dateISO) }).sort({ startTime: 1, turf: 1 }).lean();
}

/**
 * Overlay owner blocks onto availability stats without depending on whether
 * the caller built `turfs` as an object map or an array. Both shapes occurred
 * in the availability route and mixing them made a block on a booked slot
 * throw instead of rendering the slot as blocked.
 */
export function overlayBlockedTurfs(slotStats, blocks, slotKey, makeTurf) {
  for (const block of blocks || []) {
    const key = slotKey(block.startTime, block.endTime);
    if (!slotStats[key]) {
      slotStats[key] = {
        total: 0, team1: 0, team2: 0,
        hasSolo: false, soloSide: null,
        team1Slots: [], team2Slots: [], turfs: [],
      };
    }
    const stat = slotStats[key];
    if (!Array.isArray(stat.turfs)) stat.turfs = Object.values(stat.turfs);
    let turfStat = stat.turfs.find(t => Number(t.turf) === Number(block.turf));
    if (!turfStat) {
      turfStat = makeTurf(Number(block.turf));
      stat.turfs.push(turfStat);
    }
    turfStat.blocked = true;
    turfStat.blockReason = block.reason;
  }
}
