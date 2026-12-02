import dbConnect from './mongodb';
import VendorOffer from '@/models/VendorOffer';
import Owner from '@/models/User';
import Venue from '@/models/Venue';

/**
 * Venues whose owner is blocked or suspended are not bookable, whatever their
 * own `onboardingStatus` says. Pure so the rule is testable.
 * @param {Array} owners User docs with `_id`, `blocked`, `suspensionReason`
 * @returns {Set<string>} blocked owner ids
 */
export function blockedOwnerIds(owners = []) {
  return new Set(
    owners
      .filter(o => o.blocked || o.suspensionReason === 'SUSPENDED')
      .map(o => String(o._id))
  );
}

/**
 * Attach active venue/platform offers to a list of public venue DTOs so card
 * prices use the same rate function as checkout. Dates are serialised for the
 * server → client boundary. A suspended owner's venues are published as
 * `SUSPENDED` so the booking gate refuses them.
 */
export async function attachActiveOffers(venues = []) {
  if (!venues.length) return venues;
  await dbConnect();
  const ownerIds = [...new Set(venues.map(v => String(v.owner || '')).filter(Boolean))];
  const [offers, owners] = await Promise.all([
    VendorOffer.find({
      $or: [{ vendor: { $in: ownerIds } }, { vendor: null }],
      active: true,
    }).lean(),
    // A suspended owner's venues are not bookable even if their own
    // onboardingStatus still says ACTIVE — the account block is the gate.
    Owner.find({ _id: { $in: ownerIds } }).select('blocked suspensionReason').lean(),
  ]);
  const blockedOwners = blockedOwnerIds(owners);

  const serialized = offers.map(o => ({
    ...o,
    _id: o._id.toString(),
    vendor: o.vendor ? o.vendor.toString() : null,
    venue: o.venue ? o.venue.toString() : null,
    validFrom: o.validFrom ? new Date(o.validFrom).toISOString() : null,
    validTo: o.validTo ? new Date(o.validTo).toISOString() : null,
  }));

  return venues.map(v => ({
    ...v,
    // Publish a bookable status the pricing/booking gate understands.
    onboardingStatus: blockedOwners.has(String(v.owner || '')) ? 'SUSPENDED' : (v.onboardingStatus || 'ACTIVE'),
    offers: serialized.filter(o => {
      if (o.vendor === null) return true;
      if (o.vendor !== String(v.owner || '')) return false;
      return o.venue === null || o.venue === String(v._id || v.id || '');
    }),
  }));
}

export async function loadPricedVenue(venueId) {
  await dbConnect();
  const venue = await Venue.findById(venueId).lean();
  if (!venue) return null;
  const [priced] = await attachActiveOffers([{
    ...venue,
    _id: venue._id.toString(),
    owner: venue.owner ? venue.owner.toString() : '',
    id: venue._id.toString(),
  }]);
  return priced;
}
