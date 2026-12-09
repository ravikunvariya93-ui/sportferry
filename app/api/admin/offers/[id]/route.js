import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/apiGuards';
import { apiError, forbidden, badRequest, notFound } from '@/lib/apiResponse';
import dbConnect from '@/lib/mongodb';
import VendorOffer from '@/models/VendorOffer';

import { isValidObjectId } from '@/lib/vendorAuth';
import { normalizeOffer } from '@/lib/offers';

export async function PATCH(request, { params }) {
  try {
    if (!(await requireAdmin())) return forbidden();
    if (!isValidObjectId(params.id)) return badRequest('Invalid id.');
    const body = await request.json();
    await dbConnect();
    const offer = await VendorOffer.findById(params.id);
    if (!offer) return notFound('Offer not found.');

    if (body.active !== undefined && Object.keys(body).length === 1) {
      offer.active = Boolean(body.active);
    } else {
      // preserve the venue scope when the caller only edits other fields
      const venueId = body.venueId ?? (offer.venue ? offer.venue.toString() : null);
      const parsed = normalizeOffer({ ...offer.toObject(), ...body }, { vendorId: offer.vendor || null, venueId, allowPlatform: true });
      if (parsed.error) return badRequest(parsed.error);
      Object.assign(offer, parsed.value);
    }
    await offer.save();
    revalidateTag('public-venues');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/offers/[id]');
  }
}

export async function DELETE(request, { params }) {
  try {
    if (!(await requireAdmin())) return forbidden();
    if (!isValidObjectId(params.id)) return badRequest('Invalid id.');
    await dbConnect();
    await VendorOffer.deleteOne({ _id: params.id });
    revalidateTag('public-venues');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'DELETE /api/admin/offers/[id]');
  }
}
