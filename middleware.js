import NextAuth from 'next-auth';
import { authConfig } from '@/lib/auth.config';
import { NextResponse } from 'next/server';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const session = req.auth;

  // Root path redirection
  if (pathname === '/') {
    if (session?.user?.role === 'ADMIN') {
      return NextResponse.redirect(new URL('/admin', req.url));
    }
    if (session?.user?.role === 'VENDOR') {
      return NextResponse.redirect(new URL('/vendor', req.url));
    }
  }

  // Admin route protection
  if (pathname.startsWith('/admin')) {
    if (!session || session.user?.role !== 'ADMIN') {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Vendor route protection
  if (pathname.startsWith('/vendor')) {
    if (!session || session.user?.role !== 'VENDOR') {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // API protection
  if (pathname.startsWith('/api')) {
    // Allow public auth routes, cities, and venue availability/details/popularity
    const isPublicVenueApi = pathname.match(/^\/api\/venues\/[a-f\d]{24}(\/availability)?$/);
    // The Razorpay webhook authenticates itself with its own signature.
    const isPaymentWebhook = pathname === '/api/payments/webhook';
    // Venue photos are public catalogue content; the route only serves venues/* paths.
    const isVenueImage = pathname === '/api/blob';
    if (pathname.startsWith('/api/auth') || pathname === '/api/cities' || pathname === '/api/venues/popularity' || isPublicVenueApi || isPaymentWebhook || isVenueImage) {
      return NextResponse.next();
    }
    
    if (!session) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    // Protect admin APIs
    if (pathname.startsWith('/api/admin') && session.user?.role !== 'ADMIN') {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!api/auth|_next/static|_next/image|favicon.ico).*)'],
};

