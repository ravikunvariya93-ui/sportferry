import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { apiError, forbidden, badRequest, conflict } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import { auth, hasRole } from '@/lib/auth';
import { PRICE_BANDS } from '@/lib/constants';

/** Create a VENDOR account + its first venue from the admin "Add Vendor" dialog. */
export async function POST(request) {
  try {
    const session = await auth();
    if (!session || !(await hasRole(session, 'ADMIN'))) return forbidden();
    const body = await request.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const ownerName = String(body.ownerName || '').trim();
    if (!name || !email || !ownerName) {
      return badRequest('Venue name, owner name and email are required.');
    }
    await dbConnect();
    const bcrypt = (await import('bcryptjs')).default;
    const UserModel = (await import('@/models/User')).default;
    const VenueModel = (await import('@/models/Venue')).default;
    const user = await UserModel.create({
      name: ownerName, email, username: String(body.username || email).trim(), role: 'VENDOR',
      password: body.password ? await bcrypt.hash(String(body.password), 10) : '',
      phone: String(body.phone || '').trim(), city: String(body.city || '').trim(),
    });
    const price = Math.max(0, Number(body.pricePerHour) || 0) || 1000;
    const sports = (Array.isArray(body.sportTypes) ? body.sportTypes : ['Box Cricket'])
      .filter(s => ['Box Cricket', 'Football', 'Tennis', 'Badminton', 'Basketball'].includes(s));
    // Admin-created vendors follow the same approval rule as self-onboarding:
    // a venue goes live only when an admin explicitly approves it. It starts
    // PENDING so it is not silently listed in the public catalogue.
    const venue = await VenueModel.create({
      name, owner: user._id, city: String(body.city || '').trim() || 'Ahmedabad',
      area: String(body.area || '').trim() || '—', address: String(body.address || '').trim() || '—',
      sportTypes: sports.length ? sports : ['Box Cricket'],
      pricePerHour: price,
      pricing: {
        weekdayBands: Object.fromEntries(PRICE_BANDS.map(b => [b.id, price])),
        weekendBands: Object.fromEntries(PRICE_BANDS.map(b => [b.id, null])),
      },
      numberOfTurfs: Math.max(1, Math.floor(Number(body.numberOfTurfs)) || 1),
      images: [], amenities: [], onboardingStatus: 'PENDING',
    });
    revalidateTag('public-venues');
    return NextResponse.json({ venueId: venue._id.toString(), ownerId: user._id.toString() }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000) return conflict('Email already exists.');
    return apiError(error, 'POST /api/admin/vendors');
  }
}
