import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { apiError, badRequest, notFound, unauthorized, forbidden } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import Venue from '@/models/Venue';
import Turf from '@/models/Turf';
import { auth, hasRole } from '@/lib/auth';
import { normalizeCoords } from '@/lib/geo';
import { normalizeTurfSize } from '@/lib/turfs';
import { slotStartInstant } from '@/lib/ist';
import { isValidObjectId } from '@/lib/vendorAuth';

export async function GET(request, { params }) {
  try {
    const { id } = params;
    if (!isValidObjectId(id)) return badRequest('Invalid venue id.');
    await dbConnect();
    // Public endpoint: select the player-facing fields explicitly so owner
    // verification documents (Blob URLs captured during onboarding) and any
    // future internal field are never exposed to anonymous visitors.
    const venue = await Venue.findById(id)
      .select(
        'name owner sportTypes city area address pricePerHour pricing discountPercent ' +
        'numberOfTurfs images amenities rating location onboardingStatus createdAt updatedAt'
      )
      .populate('owner', 'name');

    if (!venue) {
      return notFound('Venue not found');
    }

    revalidateTag('public-venues');
    return NextResponse.json(venue);
  } catch (error) {
    return apiError(error, 'GET /api/venues/[id]');
  }
}

export async function PATCH(request, { params }) {
  try {
    const session = await auth();
    if (!session) {
      return unauthorized('Unauthorized');
    }

    const { id } = params;
    if (!isValidObjectId(id)) return badRequest('Invalid venue id.');
    await dbConnect();
    const venue = await Venue.findById(id);

    if (!venue) {
      return notFound('Venue not found');
    }

    // Check authorization: Owner or Admin
    const isAdmin = await hasRole(session, 'ADMIN');
    const isOwner = venue.owner.toString() === session.user.id;

    if (!isOwner && !isAdmin) {
      return forbidden('Unauthorized');
    }

    const body = await request.json();
    const { name, city, area, address, sportTypes, pricePerHour, discountPercent, numberOfTurfs, amenities, images, imageUrl, lat, lng, size } = body;

    // Validation
    if (!name || !city || !area || !address || !sportTypes?.length || !pricePerHour) {
      return badRequest('All required fields must be filled.');
    }

    // A price must be a real, positive number — a negative price would flow
    // into the Razorpay order amount.
    const price = Number(pricePerHour);
    if (!Number.isFinite(price) || price <= 0) {
      return badRequest('Price per hour must be a positive number.');
    }

    // The size applies to every turf/court at the venue. Older PATCH callers
    // that don't send it leave existing sizes untouched.
    let turfSize = null;
    if (size !== undefined) {
      turfSize = normalizeTurfSize(size);
      if (!turfSize.length || !turfSize.width) {
        return badRequest('Turf length and width are required.');
      }
    }

    // Update fields
    venue.name = name.trim();
    venue.city = city.trim();
    venue.area = area.trim();
    venue.address = address.trim();
    venue.sportTypes = sportTypes;
    venue.pricePerHour = price;
    if ('discountPercent' in body) {
      venue.discountPercent = Math.min(90, Math.max(0, Math.round(Number(discountPercent)) || 0));
    }
    venue.numberOfTurfs = Math.max(1, Math.floor(Number(numberOfTurfs)) || 1);
    venue.amenities = amenities || [];
    if ('lat' in body || 'lng' in body) {
      venue.location = normalizeCoords(lat, lng);
    }
    if (Array.isArray(images)) {
      venue.images = images.filter(Boolean).slice(0, 6);
    } else if (imageUrl) {
      venue.images = [imageUrl];
    }

    await venue.save();

    if (turfSize) {
      const existing = await Turf.find({ venue: venue._id }).sort({ order: 1 }).lean();
      if (existing.length) {
        await Turf.updateMany({ venue: venue._id }, { $set: { size: turfSize } });
      }
      // Legacy venues may have numberOfTurfs but no Turf documents. Create the
      // missing ones so capacity and Grounds & Courts stay in sync.
      const missing = Math.max(0, venue.numberOfTurfs - existing.length);
      if (missing) {
        const nextOrder = existing.reduce((max, t) => Math.max(max, Number(t.order) || 0), 0);
        await Turf.insertMany(Array.from({ length: missing }, (_, i) => ({
          venue: venue._id,
          name: `Turf ${nextOrder + i + 1}`,
          sport: sportTypes[0],
          size: turfSize,
          order: nextOrder + i + 1,
        })));
      }
    }

    revalidateTag('public-venues');
    return NextResponse.json(venue);
  } catch (error) {
    return apiError(error, 'PATCH /api/venues/[id]', { message: 'Something went wrong. Please try again.' });
  }
}

export async function DELETE(request, { params }) {
  try {
    const session = await auth();
    if (!session) {
      return unauthorized('Unauthorized');
    }

    const { id } = params;
    if (!isValidObjectId(id)) return badRequest('Invalid venue id.');
    await dbConnect();
    const venue = await Venue.findById(id);

    if (!venue) {
      return notFound('Venue not found');
    }

    const isAdmin = await hasRole(session, 'ADMIN');
    const isOwner = venue.owner.toString() === session.user.id;

    if (!isOwner && !isAdmin) {
      return forbidden('Unauthorized');
    }

    // Upcoming bookings must not vanish with the venue — players already paid
    // for them. Cancel (and refund) those first, then delete the venue.
    const Booking = (await import('@/models/Booking')).default;
    const now = new Date();
    const liveBookings = await Booking.find({
      venue: id,
      status: { $in: ['PENDING', 'CONFIRMED', 'PAYMENT_PENDING'] },
    });
    const upcoming = liveBookings.filter((b) => {
      const dateStr = new Date(b.date).toISOString().slice(0, 10);
      return slotStartInstant(dateStr, b.startTime) > now;
    });

    if (upcoming.length > 0) {
      return NextResponse.json(
        {
          message: `This venue still has ${upcoming.length} upcoming booking(s). Cancel them before deleting the venue.`,
          upcomingBookings: upcoming.length,
        },
        { status: 409 }
      );
    }

    // Past and cancelled bookings stay as history — deleting them would erase
    // the only record of money that moved. The ticket page tolerates the missing
    // venue, so nothing is removed here.

    // Delete the venue
    await Venue.findByIdAndDelete(id);
    revalidateTag('public-venues');

    return NextResponse.json({ message: 'Venue deleted successfully.' });
  } catch (error) {
    return apiError(error, 'DELETE /api/venues/[id]', { message: 'Internal server error.' });
  }
}

