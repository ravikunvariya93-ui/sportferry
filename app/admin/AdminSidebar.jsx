'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  LayoutDashboard, Users, Building2, CalendarCheck, CalendarDays, Gamepad2,
  Wallet, RefreshCcw, Tag, BarChart3, LifeBuoy, Settings,
  LogOut, Shield, ChevronRight, Menu, X, ScrollText
} from 'lucide-react';
import { useAdminTheme } from './AdminThemeProvider';
import { isActivePath } from '@/lib/navConfig';
import { initialsOf } from '@/lib/format';
import styles from './admin.module.css';

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/admin/vendors', label: 'Vendors', Icon: Building2 },
  { href: '/admin/users?role=PLAYER', label: 'Players', Icon: Users },
  { href: '/admin/bookings', label: 'Bookings', Icon: CalendarCheck },
  { href: '/admin/games', label: 'Games & Matching', Icon: Gamepad2 },
  { href: '/admin/calendar', label: 'Calendar (All Venues)', Icon: CalendarDays },
  { href: '/admin/payouts', label: 'Payouts & Settlements', Icon: Wallet },
  { href: '/admin/withdrawals', label: 'Withdrawals', Icon: Wallet },
  { href: '/admin/refunds', label: 'Refunds', Icon: RefreshCcw },
  { href: '/admin/promotions', label: 'Promotions & Offers', Icon: Tag },
  { href: '/admin/reports', label: 'Reports & Analytics', Icon: BarChart3 },
  { href: '/admin/support', label: 'Support & Tickets', Icon: LifeBuoy },
  { href: '/admin/audit', label: 'Audit Log', Icon: ScrollText },
  { href: '/admin/settings', label: 'Settings', Icon: Settings },
];

const SidebarContent = ({ theme, toggleTheme, pathname, adminName, handleSignOut, setMobileOpen }) => (
  <div className={styles.sidebar}>
    {/* Logo */}
    <div className={styles.sidebarLogo}>
      <Image src="/logo-mark.png" alt="" width={40} height={40} className={styles.logoIcon} />
      <div>
        <div className={styles.logoTitle}>Sportferry</div>
        <div className={styles.logoBadge}>Admin Panel</div>
      </div>
    </div>

    {/* Navigation */}
    <nav className={styles.nav}>
      <div className={styles.navLabel}>Navigation</div>
      {NAV_ITEMS.map(({ href, label, Icon }) => {
        const isActive = isActivePath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            <Icon size={18} />
            <span>{label}</span>
            {isActive && <ChevronRight size={14} className={styles.navChevron} />}
          </Link>
        );
      })}
    </nav>

    {/* Admin info + sign out */}
    <div className={styles.sidebarFooter}>
      <div className={styles.adminInfo}>
        <div className={styles.adminAvatar}>
          {initialsOf(adminName, 'A')}
        </div>
        <div className={styles.adminDetails}>
          <div className={styles.adminName}>{adminName || 'Admin'}</div>
          <div className={styles.adminRole}>Admin</div>
        </div>
      </div>
      <button className={styles.signOutBtn} onClick={handleSignOut}>
        <LogOut size={16} />
        Sign Out
      </button>
    </div>
  </div>
);

export default function AdminSidebar({ adminName }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useAdminTheme();

  const handleSignOut = async () => {
    await signOut({ redirect: false });
    router.push('/login');
  };

  return (
    <>
      {/* Desktop sidebar */}
      <div className={styles.desktopSidebar}>
        <SidebarContent 
          theme={theme} 
          toggleTheme={toggleTheme} 
          pathname={pathname} 
          adminName={adminName} 
          handleSignOut={handleSignOut} 
          setMobileOpen={() => {}}
        />
      </div>

      {/* Mobile top bar */}
      <div className={styles.mobileTopBar}>
        <div className={styles.mobileLogoArea}>
          <Shield size={18} className={styles.mobileShield} />
          <span className={styles.mobileTitle}>Admin Panel</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            className={styles.mobileMenuBtn}
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className={styles.mobileOverlay} onClick={() => setMobileOpen(false)}>
          <div className={styles.mobileDrawer} onClick={(e) => e.stopPropagation()}>
            <SidebarContent 
              theme={theme} 
              toggleTheme={toggleTheme} 
              pathname={pathname} 
              adminName={adminName} 
              handleSignOut={handleSignOut} 
              setMobileOpen={setMobileOpen}
            />
          </div>
        </div>
      )}
    </>
  );
}
