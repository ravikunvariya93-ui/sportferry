import React from 'react';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';
import HomeHero from '@/components/Home/HomeHero';
import BookingRules from '@/components/Home/BookingRules';
import TonightsGames from '@/components/Home/TonightsGames';
import FeaturedVenues from '@/components/Home/FeaturedVenues';
import { getISTDayRange, istTodayISO, istDateISO, slotStartInstant, parseSlot, firstUpcomingSlotLabel } from '@/lib/ist';
import { slotCapacityFor, slotHasAvailability, joiningBookingFor } from '@/lib/capacity';
import { PUBLIC_VENUE_FILTER } from '@/lib/constants';
import { attachActiveOffers } from '@/lib/venueOffers';
import { loadTurfsForVenues } from '@/lib/turfs';
import { turfSizeSummary } from '@/lib/turfSize';
import { cleanupExpiredPayments } from '@/lib/booking-utils';

// Public listing data is identical for every visitor — cache it for a minute
// instead of querying Mongo on every pageview. Writes invalidate via revalidateTag.
const loadPublicVenues = unstable_cache(
  async () => {
    await dbConnect();
    const rawAll = await Venue.find(PUBLIC_VENUE_FILTER).lean();
    const turfsByVenue = await loadTurfsForVenues(rawAll.map(v => v._id));
    return attachActiveOffers(rawAll.map(v => ({
      ...v,
      _id: v._id.toString(),
      owner: v.owner.toString(),
      id: v._id.toString(),
      turfSize: turfSizeSummary(turfsByVenue[v._id.toString()] || []),
    })));
  },
  ['public-venues'],
  { revalidate: 60, tags: ['public-venues'] }
);

export default async function Home() {
  const allVenues = (await loadPublicVenues()).sort((a, b) => (b.rating || 0) - (a.rating || 0));

  // Games are live data, so only that query runs per request.
  await dbConnect();
  await cleanupExpiredPayments();
  const now = new Date();
  const todayDateString = istTodayISO(now);
  const tomorrowDateString = istDateISO(1, now);
  const { startUTC: todayStart } = getISTDayRange(todayDateString);
  const { endUTC: tomorrowEnd } = getISTDayRange(tomorrowDateString);
  const windowEnd = now.getTime() + 24 * 60 * 60 * 1000;

  // Today + tomorrow: a 24-hour window can cross IST midnight. Group by date
  // as well as slot so the same label on two days never double-counts "joined".
  // Payment holds are not players yet — only PENDING/CONFIRMED bookings count.
  const upcomingBookings = await Booking.find({
    date: { $gte: todayStart, $lte: tomorrowEnd },
    status: { $in: ['PENDING', 'CONFIRMED'] },
  }).lean();

  const venueSlotMap = {};
  for (const b of upcomingBookings) {
    const vid = b.venue.toString();
    const dateISO = istDateISO(0, new Date(b.date));
    const key = `${vid}::${dateISO}::${b.startTime}::${b.endTime}`;
    if (!venueSlotMap[key]) {
      venueSlotMap[key] = {
        venueId: vid,
        date: dateISO,
        startTime: b.startTime,
        endTime: b.endTime,
        bookings: [],
      };
    }
    venueSlotMap[key].bookings.push({
      turf: b.turf,
      teamSide: b.teamSide,
      playersCount: b.playersCount || 0,
      classification: b.classification,
    });
  }

  const turfsByVenue = {};
  for (const v of allVenues) turfsByVenue[v.id] = Math.max(1, Number(v.numberOfTurfs) || 1);

  const venueGames = {};
  for (const slot of Object.values(venueSlotMap)) {
    const slotStart = slotStartInstant(slot.date, slot.startTime).getTime();
    if (slotStart < now.getTime() || slotStart > windowEnd) continue;
    if (!venueGames[slot.venueId]) venueGames[slot.venueId] = [];
    const totalJoined = slot.bookings.reduce((s, b) => s + b.playersCount, 0);
    const turfCount = turfsByVenue[slot.venueId];
    const turfPlayers = Array.from({ length: turfCount }, (_, i) => {
      const turf = i + 1;
      return slot.bookings
        .filter(b => (Math.max(1, Number(b.turf) || 1)) === turf)
        .reduce((s, b) => s + (Number(b.playersCount) || 0), 0);
    });
    const maxPlayers = slotCapacityFor(turfCount);
    // Neutral vacancy: the home card has no booking type yet, so don't apply
    // team-side reservation rules that belong to the venue's booking flow.
    const spotsLeft = maxPlayers - totalJoined;
    venueGames[slot.venueId].push({
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      joined: totalJoined,
      maxPlayers,
      spotsLeft,
      turfPlayers,
      bookable: slotHasAvailability({ bookings: slot.bookings, turfCount }),
      join: joiningBookingFor({ bookings: slot.bookings, turfCount }),
    });
  }

  // Venues with no bookings in the window still get one joinable game at the
  // next upcoming slot (0 joined), rolling to tomorrow after 23:00 IST.
  const nextSlotDate = firstUpcomingSlotLabel(todayDateString, now) ? todayDateString : tomorrowDateString;
  const nextSlot = parseSlot(firstUpcomingSlotLabel(nextSlotDate, now)) || { startTime: '06:00', endTime: '07:00' };
  for (const v of allVenues) {
    if (venueGames[v.id]?.length) continue;
    const maxPlayers = slotCapacityFor(turfsByVenue[v.id]);
    venueGames[v.id] = [{
      date: nextSlotDate,
      startTime: nextSlot.startTime,
      endTime: nextSlot.endTime,
      joined: 0,
      maxPlayers,
      spotsLeft: maxPlayers,
      turfPlayers: Array(turfsByVenue[v.id]).fill(0),
      bookable: true,
      join: null,
    }];
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '36px', paddingBottom: '40px' }}>
      <HomeHero />
      <BookingRules />
      <TonightsGames venues={allVenues} venueGames={venueGames} date={todayDateString} />
      <FeaturedVenues venues={allVenues} />
    </div>
  );
}
