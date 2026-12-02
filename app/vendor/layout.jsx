import { auth, hasRole } from '@/lib/auth';
import { redirect } from 'next/navigation';
import VendorSidebar from './VendorSidebar';

export const dynamic = 'force-dynamic';

export default async function VendorLayout({ children }) {
  const session = await auth();
  if (!session) redirect('/login');
  if (!(await hasRole(session, 'VENDOR'))) {
    // A suspended vendor still holds the VENDOR role — tell them why instead of
    // bouncing to a login that will only fail again.
    redirect('/login?error=suspended');
  }

  return (
    <>
      <VendorSidebar />
      {children}
    </>
  );
}
