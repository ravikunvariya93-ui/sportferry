import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import AuditLogClient from './AuditLogClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Audit Log | Sportferry Admin',
  description: 'Record of money-affecting admin actions.',
};

export default async function AdminAuditPage() {
  const session = await auth();
  if (!session || session.user?.role !== 'ADMIN') redirect('/login');
  return <AuditLogClient />;
}
