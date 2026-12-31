import './globals.css';
import Sidebar from '@/components/Sidebar/Sidebar';
import MobileNav from '@/components/MobileNav/MobileNav';
import MobileHeader from '@/components/Header/MobileHeader';
import AuthProvider from '@/components/AuthProvider';
import { auth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import UserDoc from '@/models/User';
import CitySync from '@/components/Header/CitySync';
import LocationModal from '@/components/LocationModal/LocationModal';
import Footer from '@/components/Footer/Footer';
import Script from 'next/script';
import GoogleAnalyticsTracker from '@/components/Analytics/GoogleAnalyticsTracker';

const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export const metadata = {
  title: 'Sportferry | Find & Book Sports Near You',
  description: 'Book the best box cricket venues in your city. Perfectly mapped out for your next game.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Sportferry',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#16a34a',
};

export default async function RootLayout({ children }) {
  const session = await auth();

  // Profile city lives in Mongo, but the topbar pill/modal read localStorage.
  // Fetch it so signed-in users see their saved city everywhere.
  let defaultCity = null;
  if (session?.user?.id) {
    try {
      await dbConnect();
      const user = await UserDoc.findById(session.user.id).select('city').lean();
      defaultCity = user?.city || null;
    } catch {
      defaultCity = null; // never let a DB hiccup break the layout
    }
  }

  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/app-icon-192.png" />
        <meta name="theme-color" content="#16a34a" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body>
        {gaId ? <GoogleAnalyticsTracker gaId={gaId} /> : null}
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
        <AuthProvider session={session}>
          <CitySync defaultCity={defaultCity} />
          <LocationModal />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <MobileHeader />
            <div style={{ display: 'flex' }}>
              <Sidebar />
              <main className="main-content">
                {children}
                <Footer />
              </main>
              <MobileNav />
            </div>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
