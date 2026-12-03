import dbConnect from './mongodb';
import UserDoc from '@/models/User';
import Booking from '@/models/Booking';
import { hoursUntilSlot } from './cancellationPolicy';
import { releaseExpiredPendingBookings } from './booking-utils';

import { getPlayerLevel, getAchievements } from './playerLevel';

/**
 * Derive a player's game stats from their bookings. One definition for every
 * screen (own profile, public profile, admin view): a booking counts as upcoming
 * until its slot starts and as played after that; cancelled and unpaid holds are
 * ignored. Bookings already released by `releaseExpiredPendingBookings` are
 * CANCELLED, so they drop out here too.
 *
 * @param {Array} bookings Booking docs (may be populated with `venue`).
 * @param {Date} [now]
 * @returns {{ gamesPlayed: number, upcoming: number, venues: number }}
 */
export function summarizePlayerBookings(bookings = [], now = new Date()) {
  let gamesPlayed = 0;
  let upcoming = 0;
  const venueSet = new Set();

  for (const b of bookings) {
    if (b.status === 'CANCELLED' || b.status === 'PAYMENT_PENDING') continue;
    if (hoursUntilSlot(b, now) > 0) upcoming += 1;
    else gamesPlayed += 1;
    const venueId = b.venue?._id || b.venue;
    if (venueId) venueSet.add(venueId.toString());
  }

  return { gamesPlayed, upcoming, venues: venueSet.size };
}

/**
 * Load a player's public profile: identity, level and stats derived from their
 * (non-cancelled) bookings. Shared by the public profile page and the admin
 * user-profile view so the two never drift apart.
 * Returns null when the id is malformed or no user exists.
 */
export async function getPlayerProfileData(userId) {
  await dbConnect();

  let user = null;
  try {
    user = await UserDoc.findById(userId).lean();
  } catch {
    user = null; // malformed ObjectId
  }
  if (!user) return null;

  // A slot that has passed without filling is cancelled, not "played".
  await releaseExpiredPendingBookings({ user: user._id });

  const bookings = await Booking.find({
    user: user._id,
    status: { $nin: ['PAYMENT_PENDING', 'CANCELLED'] },
  })
    .populate('venue', 'name city area')
    .lean();

  const now = new Date();
  const { gamesPlayed, upcoming, venues } = summarizePlayerBookings(bookings, now);
  const memberMonths = Math.max(
    0,
    Math.floor((now.getTime() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24 * 30.44))
  );

  return {
    // Public data only — this powers a page any signed-in player can open, so
    // email/role/blocked state must never be selected into the DTO.
    user: {
      id: user._id.toString(),
      name: user.name,
      username: user.username || '',
      city: user.city || '',
      createdAt: user.createdAt.toISOString(),
    },
    level: getPlayerLevel(gamesPlayed),
    achievements: getAchievements({ gamesPlayed, upcoming, venues, memberMonths }),
    stats: { gamesPlayed, upcoming, venues },
  };
}
