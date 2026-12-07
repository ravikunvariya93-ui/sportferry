import dbConnect from '@/lib/mongodb';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';
import User from '@/models/User';
import { COMMISSION_PERCENT } from '@/lib/constants';

import { loadTurfsForVenues } from '@/lib/turfs';
import { releaseExpiredPendingBookings } from '@/lib/booking-utils';
import { dailyTrendFromCounts, fillRatePct } from '@/lib/adminStats';
import { formatBookingDate, formatSlotLabel, dateToISTDateISO, istTodayISO, addDaysISO, getISTDayRange } from '@/lib/ist';

/**
 * Loads everything the vendor dashboard/pages need, scoped to the owner.
 * Returns { venues, bookings, customers, earnings }.
 */
export async function loadVendorData(ownerId) {
  await dbConnect();

  const rawVenues = await Venue.find({ owner: ownerId }).lean();
  const venueIds = rawVenues.map(v => v._id);

  await releaseExpiredPendingBookings({ venue: { $in: venueIds } });

  const turfsByVenue = await loadTurfsForVenues(venueIds);
  const venues = rawVenues.map(v => ({
    ...v,
    _id: v._id.toString(),
    owner: v.owner.toString(),
    id: v._id.toString(),
    turfs: (turfsByVenue[v._id.toString()] || []).map(t => ({ ...t, _id: t._id.toString(), venue: t.venue.toString(), id: t._id.toString() })),
  }));

  const owner = await User.findById(ownerId).select('bankDetails phone').lean();

  // Bounded list for tables. Stats below come from aggregations over all rows,
  // so a busy venue no longer loads its entire history on every page view.
  const VENDOR_BOOKING_LIMIT = 500;
  const rawBookings = await Booking.find({
    venue: { $in: venueIds },
    status: { $ne: 'PAYMENT_PENDING' },
  })
    .populate('user', 'name')
    .populate('venue', 'name')
    .sort({ createdAt: -1 })
    .limit(VENDOR_BOOKING_LIMIT)
    .lean();

  const dayStart = getISTDayRange(addDaysISO(istTodayISO(), -29)).startUTC;
  const [statsRaw, customerRows, trendRows] = await Promise.all([
    Booking.aggregate([
      { $match: { venue: { $in: venueIds }, status: { $ne: 'PAYMENT_PENDING' } } },
      { $group: {
        _id: null,
        totalBookings: { $sum: 1 },
        confirmedBookings: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, 1, 0] } },
        confirmedOnline: { $sum: { $cond: [
          { $and: [{ $eq: ['$status', 'CONFIRMED'] }, { $ne: ['$bookingType', 'OFFLINE'] }] }, 1, 0,
        ] } },
        confirmedOffline: { $sum: { $cond: [
          { $and: [{ $eq: ['$status', 'CONFIRMED'] }, { $eq: ['$bookingType', 'OFFLINE'] }] }, 1, 0,
        ] } },
        pendingBookings: { $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, 1, 0] } },
        totalPlayers: { $sum: { $cond: [
          { $ne: ['$status', 'CANCELLED'] }, { $ifNull: ['$playersCount', 0] }, 0,
        ] } },
        recentPlayers: { $sum: { $cond: [
          { $gte: ['$createdAt', dayStart] }, { $ifNull: ['$playersCount', 0] }, 0,
        ] } },
        gross: { $sum: { $cond: [
          { $and: [{ $eq: ['$status', 'CONFIRMED'] }, { $ne: ['$bookingType', 'OFFLINE'] }] },
          { $ifNull: ['$totalAmount', 0] }, 0,
        ] } },
        commission: { $sum: { $cond: [
          { $and: [{ $eq: ['$status', 'CONFIRMED'] }, { $ne: ['$bookingType', 'OFFLINE'] }] },
          { $ifNull: [
            '$commissionAmount',
            { $multiply: [{ $ifNull: ['$totalAmount', 0] }, { $divide: [{ $ifNull: ['$commissionPercent', COMMISSION_PERCENT] }, 100] }] },
          ] }, 0,
        ] } },
      } },
    ]),
    Booking.aggregate([
      { $match: { venue: { $in: venueIds }, bookingType: { $ne: 'OFFLINE' }, user: { $exists: true } } },
      { $group: {
        _id: '$user',
        bookings: { $sum: 1 },
        spent: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, { $ifNull: ['$totalAmount', 0] }, 0] } },
        lastBookingAt: { $max: '$date' },
      } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
      { $unwind: '$u' },
      { $project: { _id: 0, id: { $toString: '$_id' }, name: '$u.name', bookings: 1, spent: 1, lastBookingAt: 1 } },
    ]),
    Booking.aggregate([
      { $match: { venue: { $in: venueIds }, createdAt: { $gte: dayStart } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', timezone: 'Asia/Kolkata', date: '$createdAt' } },
        online: { $sum: { $cond: [{ $ne: ['$bookingType', 'OFFLINE'] }, 1, 0] } },
        offline: { $sum: { $cond: [{ $eq: ['$bookingType', 'OFFLINE'] }, 1, 0] } },
      } },
      { $project: { _id: 0, date: '$_id', online: 1, offline: 1 } },
    ]),
  ]);

  const bookings = rawBookings.map(b => ({
    id: b._id.toString(),
    userName: b.bookingType === 'OFFLINE' ? (b.offlineCustomerName || 'Offline Customer') : (b.user?.name || 'Unknown User'),
    userInitials: b.bookingType === 'OFFLINE' ? 'OC' : (b.user?.name ? b.user.name.substring(0, 2).toUpperCase() : '??'),
    userId: b.bookingType === 'OFFLINE' ? null : (b.user?._id?.toString() || null),
    venueId: b.venue?._id?.toString() || null,
    venueName: b.venue?.name || 'Unknown Venue',
    dateStr: formatBookingDate(b.date),
    dateISO: dateToISTDateISO(b.date),
    startTime: b.startTime || '',
    slot: formatSlotLabel(b.startTime, b.endTime, { ampm: false }),
    amount: b.totalAmount,
    status: b.status,
    bookingType: b.bookingType || 'ONLINE',
    classification: b.classification || 'SOLO',
    playersCount: b.playersCount || 1,
    cancelledBy: b.cancelledBy || null,
    cancellationReason: b.cancellationReason || null,
    refundPercent: b.refundPercent ?? 0,
    refundAmount: b.refundAmount ?? 0,
  }));

  const customers = customerRows
    .map(c => ({ ...c, name: c.name || 'Unknown User', lastBookingAt: c.lastBookingAt || null }))
    .sort((a, b) => b.spent - a.spent || b.bookings - a.bookings);

  const stats = statsRaw[0] || { totalBookings: 0, confirmedBookings: 0, confirmedOnline: 0, confirmedOffline: 0, pendingBookings: 0, totalPlayers: 0, recentPlayers: 0, gross: 0, commission: 0 };
  const grossEarnings = stats.gross || 0;
  const commission = stats.commission || 0;
  const netEarnings = grossEarnings - commission;

  const activeVenues = venues.filter(v => v.onboardingStatus === 'ACTIVE' || !v.onboardingStatus).length;

  // Capacity is real turf count × 6 per side × 2 sides × 30 days.
  const totalPlayers = stats.totalPlayers || 0;
  const turfTotal = venues.reduce((s, v) => s + Math.max(1, Number(v.numberOfTurfs) || 1), 0);
  const monthlyCapacity = Math.max(1, turfTotal) * 12 * 30;
  const occupancy = fillRatePct(stats.recentPlayers || 0, monthlyCapacity);

  // IST-bucketed (a 01:30 IST booking belongs to that IST day, not the previous UTC one).
  const trend = dailyTrendFromCounts(trendRows, 14);

  return {
    venues,
    bookings,
    customers,
    kpis: {
      totalBookings: stats.totalBookings || 0,
      confirmedBookings: stats.confirmedBookings || 0,
      confirmedOnline: stats.confirmedOnline || 0,
      confirmedOffline: stats.confirmedOffline || 0,
      pendingBookings: stats.pendingBookings || 0,
      players: totalPlayers,
      occupancy,
    },
    trend,
    bankDetails: owner?.bankDetails || {},
    onboarding: {
      // A brand-new owner with no venue yet is sent to the wizard.
      needsOnboarding: venues.length === 0,
    },
    activeVenues,
    earnings: { gross: grossEarnings, commission, net: netEarnings, commissionPercent: COMMISSION_PERCENT },
  };
}
