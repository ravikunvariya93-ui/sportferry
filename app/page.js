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
import { getISTDayRange, istTodayISO, SLOT_LABELS, isSlotLabelPast, parseSlot } from '@/lib/ist';
import { slotCapacityFor, openSeatsFor } from '@/lib/capacity';
import { PUBLIC_VENUE_FILTER } from '@/lib/constants';
import { attachActiveOffers } from '@/lib/venueOffers';

// Public listing data is identical for every visitor — cache it for a minute
// instead of querying Mongo on every pageview. Writes invalidate via revalidateTag.
const loadPublicVenues = unstable_cache(
  async () => {
    await dbConnect();
    const rawAll = await Venue.find(PUBLIC_VENUE_FILTER).lean();
    return attachActiveOffers(rawAll.map(v => ({
      ...v,
      _id: v._id.toString(),
      owner: v.owner.toString(),
      id: v._id.toString(),
    })));
  },
  ['public-venues'],
  { revalidate: 60, tags: ['public-venues'] }
);

export default async function Home() {
  const allVenues = (await loadPublicVenues()).sort((a, b) => (b.rating || 0) - (a.rating || 0));

  // Games are live data, so only that query runs per request.
  await dbConnect();
  const todayDateString = istTodayISO();
  const { startUTC: todayStart, endUTC: todayEnd } = getISTDayRange(todayDateString);

  // Only TODAY's games: grouping a slot label across two dates would double-count
  // "joined" and under-report the venue's remaining spots.
  const todayBookings = await Booking.find({
    date: { $gte: todayStart, $lte: todayEnd },
    status: { $ne: 'CANCELLED' },
  }).lean();

  const venueSlotMap = {};
  for (const b of todayBookings) {
    const vid = b.venue.toString();
    const key = `${vid}::${b.startTime}::${b.endTime}`;
    if (!venueSlotMap[key]) {
      venueSlotMap[key] = {
        venueId: vid,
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
    if (!venueGames[slot.venueId]) venueGames[slot.venueId] = [];
    const totalJoined = slot.bookings.reduce((s, b) => s + b.playersCount, 0);
    const maxPlayers = slotCapacityFor(turfsByVenue[slot.venueId]);
    // Only the seats an individual could actually take — a team owns its side
    // and the side opposite it is reserved for the opposing team.
    const spotsLeft = openSeatsFor({ bookings: slot.bookings, turfCount: turfsByVenue[slot.venueId] });
    venueGames[slot.venueId].push({
      startTime: slot.startTime,
      endTime: slot.endTime,
      joined: totalJoined,
      maxPlayers,
      spotsLeft,
    });
  }

  // Every venue should show a joinable game, even with no bookings yet — so start
  // one at the next upcoming slot (0 joined).
  const nextSlot = parseSlot(SLOT_LABELS.find(l => !isSlotLabelPast(l, todayDateString)) || SLOT_LABELS[0]);
  for (const v of allVenues) {
    if (venueGames[v.id]?.length) continue;
    const maxPlayers = slotCapacityFor(turfsByVenue[v.id]);
    venueGames[v.id] = [{
      startTime: nextSlot.startTime,
      endTime: nextSlot.endTime,
      joined: 0,
      maxPlayers,
      spotsLeft: maxPlayers,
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
