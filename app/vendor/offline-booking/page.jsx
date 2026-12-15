import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { loadVendorData } from '@/lib/vendorData';
import OfflineBookingClient from './OfflineBookingClient';

export const dynamic = 'force-dynamic';

export default async function VendorOfflineBookingPage() {
  const session = await auth();
  if (!session || session.user?.role !== 'VENDOR') redirect('/login');

  const { venues, bookings } = await loadVendorData(session.user.id);
  if (!venues.length) redirect('/vendor/onboarding');

  const mapped = venues.map(v => ({
    id: v.id,
    name: v.name,
    numberOfTurfs: v.numberOfTurfs,
    sportTypes: v.sportTypes || [],
    turfs: (v.turfs || []).map(t => ({ id: t.id, order: t.order, name: t.name, size: t.size })),
  }));

  const offlineBookings = bookings
    .filter(b => b.bookingType === 'OFFLINE')
    .slice(0, 20)
    .map(b => ({
      id: b.id,
      userName: b.userName,
      userInitials: b.userInitials,
      venueName: b.venueName,
      dateStr: b.dateStr,
      slot: b.slot,
      classification: b.classification,
      playersCount: b.playersCount,
      status: b.status,
    }));

  return <OfflineBookingClient venues={mapped} offlineBookings={offlineBookings} />;
}
