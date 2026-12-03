import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, Clock } from 'lucide-react';
import { loadVendorData } from '@/lib/vendorData';
import VendorOverview from './VendorOverview';
import VendorVenuesList from './VendorVenuesList';
import VendorBookingsTable from './VendorBookingsTable';

/** One banner telling the owner where their venue stands in the review queue. */
function ReviewBanner({ venues }) {
  const pending = venues.filter(v => v.onboardingStatus === 'PENDING');
  const rejected = venues.filter(v => v.onboardingStatus === 'REJECTED');
  const suspended = venues.filter(v => v.onboardingStatus === 'SUSPENDED');
  if (!pending.length && !rejected.length && !suspended.length) return null;

  const tone = rejected.length || suspended.length ? '#dc2626' : '#b45309';
  const bg = rejected.length || suspended.length ? 'rgba(239,68,68,0.08)' : 'rgba(251,191,36,0.12)';
  const border = rejected.length || suspended.length ? 'rgba(239,68,68,0.25)' : 'rgba(251,191,36,0.3)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '16px 18px', borderRadius: '14px', background: bg, border: `1px solid ${border}`, color: tone, fontSize: '13.5px' }}>
      {pending.map(v => (
        <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={15} />
          <span><strong>{v.name}</strong> is awaiting admin approval. It is not visible to players or open for bookings yet.</span>
        </div>
      ))}
      {rejected.map(v => (
        <div key={v.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          <AlertTriangle size={15} style={{ marginTop: '2px', flexShrink: 0 }} />
          <span>
            <strong>{v.name}</strong> was rejected{v.reviewNote ? `: “${v.reviewNote}”` : '.'}{' '}
            Fix the details below and submit again.
          </span>
        </div>
      ))}
      {suspended.map(v => (
        <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={15} />
          <span><strong>{v.name}</strong> is suspended and cannot take bookings. Contact support.</span>
        </div>
      ))}
      {(pending.length || rejected.length) > 0 && (
        <Link href="/vendor/grounds" style={{ color: tone, fontWeight: 700, fontSize: '12.5px' }}>Manage venues →</Link>
      )}
    </div>
  );
}

export const dynamic = 'force-dynamic';

export default async function VendorDashboard() {
  const session = await auth();
  if (!session || session.user.role !== 'VENDOR') {
    redirect('/login');
  }

  const { venues, bookings, kpis, earnings, onboarding } = await loadVendorData(session.user.id);

  if (onboarding.needsOnboarding) {
    redirect('/vendor/onboarding');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <ReviewBanner venues={venues} />
      <VendorOverview kpis={kpis} earnings={earnings} />
      <VendorVenuesList venues={venues} />
      <VendorBookingsTable bookings={bookings} />
    </div>
  );
}
