import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/apiGuards';
import { apiError, forbidden, badRequest, notFound } from '@/lib/apiResponse';
import { parseListParams } from '@/lib/apiParams';
import dbConnect from '@/lib/mongodb';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';
import Turf from '@/models/Turf';
import BlockedSlot from '@/models/BlockedSlot';
import User from '@/models/User';
import { escapeRegex } from '@/lib/validation';
import { recordAudit } from '@/lib/auditLog';
import { REVIEW_STATUSES, venueReviewAction } from '@/lib/venueReview';
import { releaseExpiredPendingBookings } from '@/lib/booking-utils';

export async function GET(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { page, limit, skip, searchParams } = parseListParams(request);
    const city = searchParams.get('city') || '';
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const withCounts = searchParams.get('counts') === '1';

    await dbConnect();

    await releaseExpiredPendingBookings();

    // Base filters shared by the list and the status counts.
    const baseQuery = {};
    if (city) baseQuery.city = { $regex: escapeRegex(city), $options: 'i' };
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      const owners = await User.find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id').lean();
      baseQuery.$or = [{ name: rx }, { owner: { $in: owners.map(u => u._id) } }];
    }

    const query = { ...baseQuery };
    if (status) query.onboardingStatus = status;

    const [venues, total, countsRaw] = await Promise.all([
      Venue.find(query)
        .populate('owner', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Venue.countDocuments(query),
      withCounts
        ? Venue.aggregate([
            { $match: baseQuery },
            { $group: { _id: { $ifNull: ['$onboardingStatus', 'ACTIVE'] }, count: { $sum: 1 } } },
          ])
        : [],
    ]);

    const counts = { ALL: 0 };
    countsRaw.forEach((c) => { counts[c._id] = c.count; counts.ALL += c.count; });

    // Turfs + booking counts for the listed venues.
    const venueIds = venues.map((v) => v._id);
    const [bookingCounts, turfRows] = await Promise.all([
      Booking.aggregate([
        { $match: { venue: { $in: venueIds }, bookingType: { $ne: 'OFFLINE' } } },
        { $group: { _id: '$venue', count: { $sum: 1 } } },
      ]),
      Turf.find({ venue: { $in: venueIds } }).select('venue name order sport').sort({ order: 1 }).lean(),
    ]);
    const countMap = {};
    bookingCounts.forEach((b) => { countMap[b._id.toString()] = b.count; });
    const turfMap = {};
    turfRows.forEach((t) => { (turfMap[t.venue.toString()] ||= []).push(t); });

    return NextResponse.json({
      venues: venues.map((v) => ({
        id: v._id.toString(),
        name: v.name,
        city: v.city,
        area: v.area,
        address: v.address,
        sportTypes: v.sportTypes,
        pricePerHour: v.pricePerHour,
        discountPercent: v.discountPercent || 0,
        numberOfTurfs: v.numberOfTurfs || 1,
        turfs: (turfMap[v._id.toString()] || []).map(t => ({ id: t._id.toString(), name: t.name, order: t.order, sport: t.sport })),
        images: v.images,
        amenities: v.amenities,
        rating: v.rating,
        location: v.location,
        ownerName: v.owner?.name || 'Unknown',
        ownerId: v.owner?._id?.toString() || null,
        ownerEmail: v.owner?.email || '',
        ownerPhone: v.owner?.phone || '',
        onboardingStatus: v.onboardingStatus || 'ACTIVE',
        reviewNote: v.reviewNote || '',
        reviewedAt: v.reviewedAt || null,
        bookingCount: countMap[v._id.toString()] || 0,
        joinedOn: v.createdAt,
        createdAt: v.createdAt,
      })),
      counts,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    return apiError(error, 'GET /api/admin/venues');
  }
}

export async function PATCH(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { venueId, onboardingStatus, note } = await request.json();
    if (!venueId || !REVIEW_STATUSES.includes(onboardingStatus)) {
      return badRequest('venueId and a valid onboardingStatus are required.');
    }

    await dbConnect();
    const reviewNote = String(note || '').trim().slice(0, 300);
    const preset = await Venue.findById(venueId).select('onboardingStatus').lean();
    if (!preset) return notFound('Venue not found');

    // Approve/reject decisions record when and why; suspension just flips the
    // status so the previous review history survives.
    const fields = { onboardingStatus };
    if (['ACTIVE', 'REJECTED'].includes(onboardingStatus)) {
      fields.reviewNote = reviewNote;
      fields.reviewedAt = new Date();
    }

    // Update the document itself (not a raw update) so the schema applies and
    // the new review fields are actually written.
    const venue = await Venue.findById(venueId);
    if (!venue) return notFound('Venue not found');
    Object.assign(venue, fields);
    await venue.save();

    const action = venueReviewAction(preset.onboardingStatus, onboardingStatus);

    revalidateTag('public-venues');

    await recordAudit(session, {
      action,
      entity: 'Venue',
      entityId: venue._id.toString(),
      meta: {
        from: preset.onboardingStatus,
        to: venue.onboardingStatus,
        name: venue.name,
        owner: venue.owner ? String(venue.owner) : null,
        note: reviewNote,
      },
    });

    return NextResponse.json({
      venueId: venue._id.toString(),
      onboardingStatus: venue.get('onboardingStatus'),
      reviewNote: venue.get('reviewNote') || '',
      reviewedAt: venue.get('reviewedAt') || null,
    });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/venues');
  }
}

export async function DELETE(request) {
  try {
    const session = await requireAdmin();
    if (!session) return forbidden();

    const { searchParams } = new URL(request.url);
    const venueId = searchParams.get('venueId');
    if (!venueId) return badRequest('venueId is required');

    await dbConnect();

    // Deleting a venue must not quietly cancel bookings players have paid for:
    // a bulk status flip skips the refund, the cancellation record and the
    // cancelledBy stamp. Refuse while anything live remains, exactly like the
    // vendor delete path. Past and cancelled bookings stay as history.
    const live = await Booking.countDocuments({
      venue: venueId,
      status: { $in: ['PENDING', 'CONFIRMED', 'PAYMENT_PENDING'] },
    });
    if (live > 0) {
      return NextResponse.json(
        {
          message: `This venue still has ${live} live booking(s). Cancel and refund them before deleting the venue.`,
          upcomingBookings: live,
        },
        { status: 409 }
      );
    }

    const venue = await Venue.findByIdAndDelete(venueId);
    if (!venue) return notFound('Venue not found');

    // Only the venue's own children are removed; booking history is kept so the
    // record of money that moved survives.
    await Promise.all([
      Turf.deleteMany({ venue: venueId }),
      BlockedSlot.deleteMany({ venue: venueId }),
    ]);

    await recordAudit(session, {
      action: 'venue.delete',
      entity: 'Venue',
      entityId: venueId,
      meta: { name: venue.name, owner: venue.owner ? String(venue.owner) : null },
    });

    revalidateTag('public-venues');
    return NextResponse.json({ message: 'Venue deleted successfully' });
  } catch (error) {
    return apiError(error, 'DELETE /api/admin/venues');
  }
}
