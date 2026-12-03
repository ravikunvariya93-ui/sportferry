import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Venue from '@/models/Venue';
import Booking from '@/models/Booking';
import { loadTurfs } from '@/lib/turfs';
import { PRICE_BANDS } from '@/lib/constants';
import OnboardingWizard from './OnboardingWizard';

export const dynamic = 'force-dynamic';

export default async function VendorOnboardingPage({ searchParams }) {
  const session = await auth();
  if (!session || session.user?.role !== 'VENDOR') redirect('/login');

  // "Add Venue" from Grounds & Courts starts a fresh wizard even when this
  // vendor already has a live venue; the default path resumes their first one.
  const addingNew = searchParams?.new === '1';
  await dbConnect();
  const user = await User.findById(session.user.id).select('name email phone bankDetails').lean();
  const venue = addingNew ? null : await Venue.findOne({ owner: session.user.id }).sort({ createdAt: 1 }).lean();
  const turfs = venue ? await loadTurfs(venue._id) : [];
  const hasBookings = venue ? (await Booking.countDocuments({ venue: venue._id })) > 0 : false;

  if (venue && venue.onboardingStatus === 'ACTIVE') {
    return (
      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '48px 20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 800 }}>Your ground is live</h1>
        <p style={{ color: 'var(--muted)', fontSize: '14px', lineHeight: '1.7' }}>
          Onboarding is complete. Resubmitting it would replace your turf layout and take the venue
          offline. Manage turfs in Grounds &amp; Courts and rates in Pricing &amp; Rules instead.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link href="/vendor/grounds" className="btn-primary" style={{ padding: '12px 20px', borderRadius: '10px', fontWeight: 600 }}>Grounds &amp; Courts</Link>
          <Link href="/vendor/pricing" className="btn-primary" style={{ padding: '12px 20px', borderRadius: '10px', fontWeight: 600 }}>Pricing &amp; Rules</Link>
        </div>
      </div>
    );
  }

  // A venue that already has bookings keeps its turf grid: resubmitting the
  // wizard would delete and re-create the turfs and re-point booking history.
  if (venue && hasBookings) {
    return (
      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '48px 20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 800 }}>This venue can’t be resubmitted</h1>
        <p style={{ color: 'var(--muted)', fontSize: '14px', lineHeight: '1.7' }}>
          It already has bookings on record, so the turf layout is fixed. Its current status is{' '}
          <strong>{venue.onboardingStatus}</strong>.
          {venue.reviewNote ? ` Admin note: “${venue.reviewNote}”.` : ''} Contact support if you need a change.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link href="/vendor" className="btn-primary" style={{ padding: '12px 20px', borderRadius: '10px', fontWeight: 600 }}>Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  const initial = venue ? {
    venueId: venue._id.toString(),
    venue: {
      name: venue.name || '',
      city: venue.city || '',
      area: venue.area || '',
      address: venue.address || '',
      location: venue.location || null,
      sportTypes: venue.sportTypes || [],
      amenities: venue.amenities || [],
      images: venue.images || [],
      discountPercent: venue.discountPercent || 0,
      pricing: {
        weekdayBands: Object.fromEntries(PRICE_BANDS.map(b => [b.id, venue.pricing?.weekdayBands?.[b.id] ?? ''])),
        weekendBands: Object.fromEntries(PRICE_BANDS.map(b => [b.id, venue.pricing?.weekendBands?.[b.id] ?? ''])),
      },
      documents: venue.documents || {},
    },
    turfs: turfs.map(t => ({ name: t.name, sport: t.sport, size: t.size || { unit: 'Feet' }, surface: t.surface, playingFormat: t.playingFormat, lighting: t.lighting })),
  } : null;

  return (
    <OnboardingWizard
      userName={user?.name || session.user.name}
      userEmail={user?.email || session.user.email}
      initialPhone={user?.phone || ''}
      initialBank={user?.bankDetails || {}}
      initial={initial}
    />
  );
}
