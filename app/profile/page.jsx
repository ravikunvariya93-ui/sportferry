import React from 'react';

export const metadata = {
  title: 'My Profile | Sportferry',
  description: 'Manage your Sportferry account, roles, and personal information.',
};
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import dbConnect from '@/lib/mongodb';
import UserDoc from '@/models/User';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';

import { formatToAMPM, formatBookingDate } from '@/lib/ist';
import { formatINR } from '@/lib/format';
import { getPlayerLevel, getAchievements } from '@/lib/playerLevel';
import { summarizePlayerBookings } from '@/lib/profileData';
import { releaseExpiredPendingBookings } from '@/lib/booking-utils';
import ProfileClient from './ProfileClient';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await auth();

  if (!session) {
    redirect('/login?callbackUrl=%2Fprofile');
  }

  await dbConnect();
  const user = await UserDoc.findById(session.user.id).lean();

  if (!user) {
    redirect('/login?callbackUrl=%2Fprofile');
  }

  // Expired PENDING bookings are cancellations, not games played.
  await releaseExpiredPendingBookings({ user: session.user.id });

  const [rawBookings, venueCount] = await Promise.all([
    Booking.find({ user: session.user.id, status: { $ne: 'PAYMENT_PENDING' } })
      .populate('venue', 'name area city')
      .sort({ createdAt: -1 })
      .lean(),
    Venue.countDocuments({ owner: user._id }),
  ]);

  // Same derivation the public profile uses, so the two can never disagree.
  const { gamesPlayed, upcoming, venues: venuesPlayed } = summarizePlayerBookings(rawBookings);
  const bookingsSummary = { total: gamesPlayed + upcoming, upcoming, past: gamesPlayed };
  const memberMonths = Math.max(
    0,
    Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24 * 30.44))
  );

  const level = getPlayerLevel(gamesPlayed);
  const achievements = getAchievements({ gamesPlayed, upcoming, venues: venuesPlayed, memberMonths });
  const playerStats = { gamesPlayed, upcoming, venues: venuesPlayed };

  const recentBookings = rawBookings.slice(0, 4).map(b => ({
    id: b._id.toString(),
    venue: b.venue?.name || 'Venue',
    area: b.venue ? `${b.venue.area}, ${b.venue.city}` : '',
    date: formatBookingDate(b.date),
    time: `${formatToAMPM(b.startTime)} – ${formatToAMPM(b.endTime)}`,
    status: b.status,
    amount: formatINR(b.totalAmount),
  }));

  const serializedUser = {
    name: user.name,
    username: user.username || '',
    email: user.email || '',
    phone: user.phone || '',
    city: user.city || '',
    role: user.role,
    createdAt: user.createdAt.toISOString(),
    hasPassword: !!user.password,
  };

  return (
    <ProfileClient
      initialUser={serializedUser}
      bookingsSummary={bookingsSummary}
      recentBookings={recentBookings}
      venueCount={venueCount}
      level={level}
      achievements={achievements}
      playerStats={playerStats}
    />
  );
}
