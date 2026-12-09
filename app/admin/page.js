import { auth } from '@/lib/auth';
import { formatDayMonth } from '@/lib/format';
import { redirect } from 'next/navigation';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';
import Turf from '@/models/Turf';
import { COMMISSION_PERCENT } from '@/lib/constants';
import { PLAYERS_PER_SIDE } from '@/lib/capacity';
import { getISTDayRange, istTodayISO, addDaysISO } from '@/lib/ist';
import {
  commissionOf, breakdownFromCounts, dailyTrendFromCounts, fillRatePct,
} from '@/lib/adminStats';
import { releaseExpiredPendingBookings } from '@/lib/booking-utils';
import AdminOverviewClient from './AdminOverviewClient';

export const dynamic = 'force-dynamic';

async function getStats() {
  await dbConnect();

  // Expired PENDING bookings are cancelled (and refunded) before any count.
  await releaseExpiredPendingBookings();

  // IST boundaries — the server runs UTC, and the Bookings page counts its tabs
  // on IST days. server-local midnight disagreed with it for 5½ hours a day.
  const todayISO = istTodayISO();
  const startOfDay = getISTDayRange(todayISO).startUTC;
  const startOfMonth = getISTDayRange(`${todayISO.slice(0, 7)}-01`).startUTC;
  const startOfWindow = getISTDayRange(addDaysISO(todayISO, -29)).startUTC;

  const [
    totalBookings, cancelledBookings, pendingBookings, confirmedBookings,
    bookingsToday, newUsersThisMonth,
    totalTurfs, activeVenues, registeredPlayers, pendingVendors,
    totalsRaw, recentRaw, topVenuesRaw, breakdownRaw, trendRaw,
  ] = await Promise.all([
    Booking.countDocuments({ status: { $ne: 'PAYMENT_PENDING' } }),
    Booking.countDocuments({ status: 'CANCELLED' }),
    Booking.countDocuments({ status: 'PENDING' }),
    Booking.countDocuments({ status: 'CONFIRMED' }),
    Booking.countDocuments({ createdAt: { $gte: startOfDay }, status: { $ne: 'PAYMENT_PENDING' } }),
    User.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Turf.countDocuments({}),
    Venue.countDocuments({ onboardingStatus: 'ACTIVE' }),
    User.countDocuments({ role: 'PLAYER' }),
    Venue.countDocuments({ onboardingStatus: 'PENDING' }),
    // One pass over the collection for every derived KPI. The old version
    // loaded all bookings into memory and reduced them in JS.
    Booking.aggregate([
      { $match: { status: { $ne: 'PAYMENT_PENDING' } } },
      { $group: {
        _id: null,
        confirmedGross: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, { $ifNull: ['$totalAmount', 0] }, 0] } },
        recentPlayers: { $sum: { $cond: [{ $gte: ['$createdAt', startOfWindow] }, { $ifNull: ['$playersCount', 0] }, 0] } },
      } },
    ]),
    Booking.find({ status: { $ne: 'PAYMENT_PENDING' } })
      .sort({ createdAt: -1 }).limit(10)
      .populate('venue', 'name city')
      .populate('user', 'name email')
      .select('venue user status totalAmount date bookingType offlineCustomerName')
      .lean(),
    Booking.aggregate([
      { $match: { status: { $nin: ['PAYMENT_PENDING', 'CANCELLED'] } } },
      { $group: { _id: '$venue', count: { $sum: 1 }, revenue: { $sum: '$totalAmount' } } },
      { $sort: { count: -1 } }, { $limit: 5 },
      { $lookup: { from: 'venues', localField: '_id', foreignField: '_id', as: 'v' } },
      { $unwind: { path: '$v', preserveNullAndEmptyArrays: true } },
      { $project: { count: 1, revenue: 1, name: '$v.name', city: '$v.city' } },
    ]),
    // Booking mix and the 30-day trend, both grouped inside MongoDB.
    Booking.aggregate([
      { $match: { status: { $ne: 'CANCELLED' } } },
      { $group: { _id: { classification: '$classification', bookingType: '$bookingType' }, count: { $sum: 1 } } },
      { $project: { _id: 0, classification: '$_id.classification', bookingType: '$_id.bookingType', count: 1 } },
    ]),
    Booking.aggregate([
      { $match: { status: { $ne: 'CANCELLED' }, createdAt: { $gte: startOfWindow } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', timezone: 'Asia/Kolkata', date: '$createdAt' } },
        online: { $sum: { $cond: [{ $ne: ['$bookingType', 'OFFLINE'] }, 1, 0] } },
        offline: { $sum: { $cond: [{ $eq: ['$bookingType', 'OFFLINE'] }, 1, 0] } },
      } },
      { $project: { _id: 0, date: '$_id', online: 1, offline: 1 } },
    ]),
  ]);

  const totals = totalsRaw[0] || { confirmedGross: 0, recentPlayers: 0 };
  // "Total Players" means registered players, not seats across bookings —
  // cancelled/offline bookings must not inflate it.
  const totalPlayers = registeredPlayers;
  const grossBookingValue = totals.confirmedGross || 0;
  const commission = commissionOf(grossBookingValue, COMMISSION_PERCENT);
  // Real turfs, not an assumed 4 per venue.
  const monthlyCapacity = Math.max(1, totalTurfs) * PLAYERS_PER_SIDE * 2 * 30;

  return {
    totalBookings, cancelledBookings, pendingBookings, confirmedBookings,
    bookingsToday, newUsersThisMonth,
    totalPlayers, grossBookingValue, commission, commissionPercent: COMMISSION_PERCENT,
    totalTurfs, activeVenues, registeredPlayers, pendingVendors,
    fillRate: fillRatePct(totals.recentPlayers || 0, monthlyCapacity),
    trend: dailyTrendFromCounts(trendRaw, 30),
    breakdown: breakdownFromCounts(breakdownRaw),
    topVenues: topVenuesRaw.map((v) => ({
      id: v._id.toString(), name: v.name || 'Unknown', city: v.city || '', count: v.count, revenue: v.revenue,
    })),
    recentBookings: recentRaw.map((b) => ({
      id: b._id.toString(),
      venueName: b.venue?.name || 'N/A',
      venueCity: b.venue?.city || '',
      userName: b.user?.name || b.offlineCustomerName || 'Walk-in',
      userId: b.user?._id?.toString() || null,
      status: b.status,
      amount: b.totalAmount,
      dateStr: formatDayMonth(b.date),
      createdAt: b.createdAt?.toISOString(),
    })),
  };
}

export default async function AdminOverviewPage() {
  const session = await auth();
  if (!session || session.user?.role !== 'ADMIN') redirect('/login');

  const stats = await getStats();
  return <AdminOverviewClient stats={stats} />;
}
