'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, Calendar, User, LayoutDashboard } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { isActivePath } from '@/lib/navConfig';
import { clsx } from 'clsx';
import styles from './MobileNav.module.css';

const MobileNav = () => {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isLoading = status === 'loading';

  // Admin and vendor portals ship their own mobile navigation (VendorSidebar's
  // chip strip), so the global bar would stack a second one. Loading shows nothing.
  if (pathname?.startsWith('/admin') || pathname?.startsWith('/vendor') || isLoading) return null;

  const isAdmin = session?.user?.role === 'ADMIN';
  const isVendor = session?.user?.role === 'VENDOR';

  let navItems = [
    { name: 'Home', icon: Home, path: '/' },
    { name: 'Explore', icon: Search, path: '/explore' },
  ];

  if (isAdmin) {
    navItems = [
      { name: 'Dashboard', icon: LayoutDashboard, path: '/admin' },
      { name: 'Home', icon: Home, path: '/' },
      { name: 'Explore', icon: Search, path: '/explore' },
      { name: 'Bookings', icon: Calendar, path: '/admin/bookings' },
      { name: 'Profile', icon: User, path: '/profile' },
    ];
  } else if (isVendor) {
    navItems = [
      { name: 'Dashboard', icon: LayoutDashboard, path: '/vendor' },
      { name: 'Home', icon: Home, path: '/' },
      { name: 'Explore', icon: Search, path: '/explore' },
      { name: 'Bookings', icon: Calendar, path: '/vendor/bookings' },
      { name: 'Profile', icon: User, path: '/profile' },
    ];
  } else if (session?.user) {
    navItems = [
      { name: 'Home', icon: Home, path: '/' },
      { name: 'Explore', icon: Search, path: '/explore' },
      { name: 'Bookings', icon: Calendar, path: '/bookings' },
      { name: 'Profile', icon: User, path: '/profile' },
    ];
  } else {
    // Signed out: the protected tabs would only bounce to /login, so surface
    // the sign-in destination instead of hiding navigation entirely.
    navItems = [
      { name: 'Home', icon: Home, path: '/' },
      { name: 'Explore', icon: Search, path: '/explore' },
      { name: 'Sign In', icon: User, path: '/login' },
    ];
  }

  return (
    <nav className={styles.mobileNav}>
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = isActivePath(pathname, item.path, { exact: true });
        return (
          <Link 
            key={item.name} 
            href={item.path}
            className={clsx(styles.navItem, isActive && styles.active)}
          >
            <Icon size={24} />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileNav;
