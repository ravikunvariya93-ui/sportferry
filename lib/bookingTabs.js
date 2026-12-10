import { getISTDayRange, istHHMM, istTodayISO } from './ist';

export const BOOKING_TABS = ['ALL', 'UPCOMING', 'ACTIVE', 'COMPLETED', 'CANCELLED'];

const LIVE_STATUSES = ['PENDING', 'CONFIRMED'];

// Each tab is a disjoint slice of the ledger: CANCELLED, the slot covering
// "now" (ACTIVE), slots starting later (UPCOMING), slots already over
// (COMPLETED). PAYMENT_PENDING is excluded by the caller's base query.
export function bookingTabQuery(tab, now = new Date()) {
  const day = getISTDayRange(istTodayISO(now));
  const clock = istHHMM(now);
  const today = { $gte: day.startUTC, $lte: day.endUTC };
  const live = { status: { $in: LIVE_STATUSES } };

  if (tab === 'UPCOMING') {
    return { ...live, $or: [
      { date: { $gt: day.endUTC } },
      { date: today, startTime: { $gt: clock } },
    ] };
  }

  if (tab === 'ACTIVE') {
    const currentSlots = [
      { date: today, startTime: { $lte: clock }, endTime: { $gt: clock } },
    ];
    // The 23:00 slot ends at "00:00" on the next date, so string comparison
    // needs an explicit branch during that last hour.
    if (clock >= '23:00') currentSlots.push({ date: today, startTime: '23:00', endTime: '00:00' });
    return { ...live, $or: currentSlots };
  }

  if (tab === 'COMPLETED') {
    return { status: 'CONFIRMED', $or: [
      { date: { $lt: day.startUTC } },
      { date: today, endTime: { $lte: clock, $ne: '00:00' } },
    ] };
  }

  if (tab === 'CANCELLED') return { status: 'CANCELLED' };
  return null;
}
