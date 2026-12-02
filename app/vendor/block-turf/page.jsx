import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { loadVendorData } from '@/lib/vendorData';
import BlockTurfClient from './BlockTurfClient';

export const dynamic = 'force-dynamic';

export default async function VendorBlockTurfPage() {
  const session = await auth();
  if (!session || session.user?.role !== 'VENDOR') redirect('/login');

  const { venues } = await loadVendorData(session.user.id);
  if (!venues.length) redirect('/vendor/onboarding');

  const mapped = venues.map(v => ({ id: v.id, name: v.name, turfs: v.turfs || [] }));
  return <BlockTurfClient venues={mapped} />;
}
