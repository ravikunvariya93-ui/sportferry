'use client';

import React, { useState } from 'react';
import { formatINR } from '@/lib/format';
import { CONFIRM_PLAYERS } from '@/lib/capacity';
import {
  TrendingUp, CalendarDays, IndianRupee, Percent, Plus, Building2,
  Wallet, Info, AlertTriangle, CheckCircle2, Clock, CalendarCheck,
} from 'lucide-react';
import Link from 'next/link';

function Kpi({ label, value, sub, Icon, color, href }) {
  const content = (
    <>
      <div style={{ width: '46px', height: '46px', borderRadius: '14px', background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', color, flexShrink: 0 }}>
        <Icon size={22} />
      </div>
      <div>
        <div style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '2px' }}>{label}</div>
        <div style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.5px' }}>{value}</div>
        {sub && <div style={{ fontSize: '11.5px', color, fontWeight: 600, marginTop: '2px' }}>{sub}</div>}
      </div>
    </>
  );
  const style = { padding: '22px', display: 'flex', alignItems: 'center', gap: '16px' };

  if (href) {
    return (
      <Link href={href} className="glass-morphism" style={{ ...style, textDecoration: 'none', color: 'inherit', cursor: 'pointer' }}>
        {content}
      </Link>
    );
  }
  return <div className="glass-morphism" style={style}>{content}</div>;
}

export default function VendorOverview({ kpis, earnings }) {
  const [showInstructions, setShowInstructions] = useState(false);

  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '30px', fontWeight: 800, marginBottom: '6px', letterSpacing: '-0.5px' }}>Dashboard</h1>
          <p style={{ color: 'var(--muted)', fontSize: '15px' }}>Here&apos;s how your venues are performing.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link href="/vendor/offline-booking" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px', borderRadius: '12px', fontWeight: 600, background: 'var(--secondary)', border: '1px solid var(--glass-border)', color: 'var(--foreground)', textDecoration: 'none' }}>
            <CalendarDays size={18} /> Offline Booking
          </Link>
          <Link href="/vendor/calendar" className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px', borderRadius: '12px', fontWeight: 600, textDecoration: 'none' }}>
            <CalendarDays size={18} /> Open Calendar
          </Link>
        </div>
      </header>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '20px' }}>
        <Kpi label="Confirmed Online" value={kpis.confirmedOnline} Icon={CheckCircle2} color="#22c55e" href="/vendor/bookings?status=CONFIRMED&bookingType=ONLINE" />
        <Kpi label="Confirmed Offline" value={kpis.confirmedOffline} Icon={CalendarCheck} color="#8b5cf6" href="/vendor/bookings?status=CONFIRMED&bookingType=OFFLINE" />
        <Kpi label="Pending Bookings" value={kpis.pendingBookings} Icon={Clock} color="#f59e0b" href="/vendor/bookings?status=PENDING" />
        <Kpi label="Total Bookings" value={kpis.totalBookings} Icon={CalendarDays} color="#38bdf8" href="/vendor/bookings" />
        <Kpi label="Players" value={kpis.players} Icon={TrendingUp} color="#8b5cf6" />
        <Kpi label={`Net Earnings (after ${earnings.commissionPercent}%)`} value={`${formatINR(earnings.net)}`} Icon={IndianRupee} color="#10b981" />
        <Kpi label="Occupancy" value={`${kpis.occupancy}%`} Icon={Percent} color="#f59e0b" />
      </div>

      {/* Quick actions */}
      <section className="glass-morphism" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Quick Actions</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
          {[
            { href: '/vendor/grounds', label: 'Add / Manage Venues', Icon: Building2 },
            { href: '/vendor/grounds', label: 'Manage Turfs & Courts', Icon: Plus },
            { href: '/vendor/pricing', label: 'Pricing & Rules', Icon: IndianRupee },
            { href: '/vendor/earnings', label: 'View Payouts', Icon: Wallet },
          ].map(({ href, label, Icon }) => (
            <Link key={label} href={href} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px', borderRadius: '12px', background: 'var(--secondary)', border: '1px solid var(--glass-border)', textDecoration: 'none', color: 'inherit', fontWeight: 600, fontSize: '13.5px' }}>
              <Icon size={18} color="var(--primary)" /> {label}
            </Link>
          ))}
        </div>
      </section>

      {/* Guidelines (collapsible) */}
      <section>
        <button
          onClick={() => setShowInstructions(v => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontWeight: 600, fontSize: '13px', fontFamily: 'inherit' }}
        >
          <Info size={15} /> Vendor guidelines {showInstructions ? '▾' : '▸'}
        </button>
        {showInstructions && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '12px', marginTop: '12px' }}>
            {[
              { Icon: Wallet, color: '#10b981', title: `Commission: ${earnings.commissionPercent}%`, text: `Sportferry deducts ${earnings.commissionPercent}% from each confirmed booking.` },
              { Icon: AlertTriangle, color: '#f59e0b', title: 'No Cancellation', text: 'Vendors cannot cancel bookings. Contact admin if needed.' },
              { Icon: CheckCircle2, color: '#22c55e', title: 'Auto-Confirm', text: `A turf confirms once it holds ${CONFIRM_PLAYERS} players in total.` },
              { Icon: CalendarDays, color: '#8b5cf6', title: 'Monthly Withdrawal', text: 'Request one withdrawal per month from Payouts.' },
            ].map(({ Icon, color, title, text }) => (
              <div key={title} style={{ padding: '14px', background: 'var(--secondary)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <Icon size={15} color={color} />
                  <span style={{ fontSize: '13px', fontWeight: 700, color }}>{title}</span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: 1.6 }}>{text}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
