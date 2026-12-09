import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireVendorSession } from '@/lib/apiGuards';
import { apiError, forbidden, badRequest } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import VendorOffer from '@/models/VendorOffer';
import Venue from '@/models/Venue';


import { normalizeOffer } from '@/lib/offers';
import { serializeDoc, serializeList } from '@/lib/serialize';

export async function GET() {
  try {
    const session = await requireVendorSession();
    if (!session) return forbidden();
    await dbConnect();
    const offers = await VendorOffer.find({ vendor: session.user.id }).sort({ createdAt: -1 }).lean();
    const venues = await Venue.find({ owner: session.user.id }).select('name').lean();
    return NextResponse.json({
      offers: serializeList(offers, { keepLegacyId: true }),
      venues: venues.map(v => ({ id: v._id.toString(), name: v.name })),
    });
  } catch (error) {
    return apiError(error, 'GET /api/vendor/offers');
  }
}

export async function POST(request) {
  try {
    const session = await requireVendorSession();
    if (!session) return forbidden();
    const body = await request.json();
    await dbConnect();
    const venueId = body?.venueId || null;
    if (venueId) {
      const owned = await Venue.findOne({ _id: venueId, owner: session.user.id }).select('_id').lean();
      if (!owned) return badRequest('Pick one of your venues.');
    }
    const parsed = normalizeOffer(body, { vendorId: session.user.id, venueId });
    if (parsed.error) return badRequest(parsed.error);
    const offer = await VendorOffer.create(parsed.value);
    revalidateTag('public-venues');
    return NextResponse.json({ offer: serializeDoc(offer, { keepLegacyId: true }) }, { status: 201 });
  } catch (error) {
    return apiError(error, 'POST /api/vendor/offers');
  }
}
