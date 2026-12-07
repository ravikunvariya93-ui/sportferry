import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import VendorSidebar from './VendorSidebar';
import { SUPPORT_EMAIL } from '@/lib/constants';

export const dynamic = 'force-dynamic';

function AccessDenied({ title, text, links }) {
  return (
    <main style={{ maxWidth: '620px', margin: '60px auto', padding: '0 20px' }}>
      <div className="glass-morphism" style={{ padding: '32px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: 800, marginBottom: '12px' }}>{title}</h1>
        <p style={{ color: 'var(--muted)', fontSize: '14px', lineHeight: 1.7, marginBottom: '20px' }}>{text}</p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="btn-primary" style={{ padding: '11px 18px', borderRadius: '10px', fontWeight: 600 }}>
              {label}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}

export default async function VendorLayout({ children }) {
  const session = await auth();
  if (!session) redirect('/login');

  await dbConnect();
  const user = await User.findById(session.user.id).select('role blocked suspensionReason').lean();
  if (!user) redirect('/login');

  if (user.role !== 'VENDOR') {
    return (
      <AccessDenied
        title="Ground owner access required"
        text="This account is a player account, so the vendor dashboard isn't available to it. List your ground to switch to a ground-owner account, or sign in with the account that owns your venue."
        links={[['/list-your-ground', 'List your ground'], ['/', 'Back to home']]}
      />
    );
  }

  if (user.blocked) {
    return (
      <AccessDenied
        title="Your vendor account is suspended"
        text={user.suspensionReason === 'SUSPENDED'
          ? `Contact ${SUPPORT_EMAIL} to resolve it.`
          : `This account has been blocked. Contact ${SUPPORT_EMAIL} if you think this is a mistake.`}
        links={[['/login', 'Sign in with another account']]}
      />
    );
  }

  return (
    <>
      <VendorSidebar />
      {children}
    </>
  );
}
