import React from 'react';
import { unstable_cache } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import Venue from '@/models/Venue';
import { PUBLIC_VENUE_FILTER } from '@/lib/constants';
import { attachActiveOffers } from '@/lib/venueOffers';
import ExploreClient from '@/components/Explore/ExploreClient';

// Shared cache key/tag with the home page — one cached dataset serves both.
const loadVenues = unstable_cache(
  async () => {
    await dbConnect();
    const rows = await Venue.find(PUBLIC_VENUE_FILTER).lean();
    return attachActiveOffers(rows.map(v => ({
      ...v,
      _id: v._id.toString(),
      owner: v.owner.toString(),
      id: v._id.toString(),
    })));
  },
  ['public-venues'],
  { revalidate: 60, tags: ['public-venues'] }
);

export const metadata = {
  title: 'Explore Venues | Sportferry',
  description: 'Find and book the best sports venues, turfs, and courts near you.',
};

export default async function ExplorePage() {
  const allVenues = await loadVenues();

  return (
    <div style={{ padding: '40px 0' }}>
      <ExploreClient initialVenues={allVenues} />
    </div>
  );
}
