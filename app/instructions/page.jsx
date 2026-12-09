'use client';

import React, { useState } from 'react';
import { COMMISSION_PERCENT } from '@/lib/constants';
import { CONFIRM_PLAYERS } from '@/lib/capacity';
import { Users, Building2, Shield, Clock, CreditCard, AlertTriangle, CheckCircle, Wallet, Info, Zap } from 'lucide-react';

const TABS = [
  { key: 'players', label: 'For Players', Icon: Users },
  { key: 'vendors', label: 'For Vendors', Icon: Building2 },
];

export default function InstructionsPage() {
  const [activeTab, setActiveTab] = useState('players');

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 20px 80px' }}>
      <div style={{ textAlign: 'center', marginBottom: '48px' }}>
        <div style={{ display: 'inline-flex', padding: '10px', background: 'rgba(22,163,74,0.1)', borderRadius: '16px', marginBottom: '16px' }}>
          <Info size={32} color="var(--primary)" />
        </div>
        <h1 style={{ fontSize: '36px', fontWeight: 800, letterSpacing: '-1px', marginBottom: '8px' }}>Platform Guidelines</h1>
        <p style={{ color: 'var(--muted)', fontSize: '16px' }}>How booking, payment, and venue management work on Sportferry</p>
      </div>

      <div style={{ display: 'flex', gap: '4px', background: 'var(--secondary)', borderRadius: '14px', padding: '4px', marginBottom: '40px' }}>
        {TABS.map(({ key, label, Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            style={{
              flex: 1, padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: '700',
              cursor: 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              background: activeTab === key ? 'var(--primary)' : 'transparent',
              color: activeTab === key ? 'white' : 'var(--foreground)',
              border: 'none',
            }}
          >
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>

      {activeTab === 'players' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <InstructionCard icon={<Zap size={22} color="#22c55e" />} title="How booking works" color="#22c55e">
            <ul>
              <li>Browse a venue, pick a date and a one-hour slot between 06:00 and 23:00 IST. Past slots cannot be booked.</li>
              <li>Choose <strong>Solo</strong> (1–2 players), <strong>Team</strong> (4–6 players), or <strong>Group</strong> (exactly 12 players for the whole turf).</li>
              <li>Multiple slots can be selected in one online booking request.</li>
              <li>An online payment first creates a temporary hold. It becomes a booking only after Razorpay captures the payment; unpaid holds are deleted after 15 minutes.</li>
              <li>A booking confirms automatically when its turf and slot reach <strong>{CONFIRM_PLAYERS} players in total</strong>, in any split (8v0, 6v2, 4v4, and so on). Counts are per turf, not across the whole venue.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<Shield size={22} color="#3b82f6" />} title="Cancellation and refunds" color="#3b82f6">
            <ul>
              <li>24 hours or more before the slot: <strong>100% refund</strong>.</li>
              <li>12–24 hours before: <strong>50% refund</strong>.</li>
              <li>Less than 12 hours before: <strong>no refund</strong>.</li>
              <li>After the slot starts: cancellation is blocked.</li>
              <li>If a pending game stays underfilled until the slot passes, it is cancelled automatically and fully refunded. There is no separate no-show penalty.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<CheckCircle size={22} color="#10b981" />} title="Rules and etiquette" color="#10b981">
            <ul>
              <li>Wear non-marking shoes on the turf.</li>
              <li>Arrive at least 10 minutes before your slot.</li>
              <li>Respect fellow players and venue staff.</li>
              <li>Keep food and drinks off the playing surface.</li>
              <li>Report equipment damage to the venue immediately.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<CreditCard size={22} color="#8b5cf6" />} title="Payments and refund status" color="#8b5cf6">
            <ul>
              <li>The hourly rate is the price of one full six-player side. Your charge is pro-rated by your player count after discounts and offers.</li>
              <li>A Group booking pays for the full twelve-player turf.</li>
              <li>A refund is shown as refunded only after Razorpay confirms completion. Failed attempts are retried automatically; see the full policy for status meanings.</li>
            </ul>
          </InstructionCard>
        </div>
      )}

      {activeTab === 'vendors' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <InstructionCard icon={<Wallet size={22} color="#10b981" />} title="Commission" color="#10b981">
            <ul>
              <li>Sportferry records a <strong>{COMMISSION_PERCENT}% commission</strong> on confirmed online bookings.</li>
              <li>The commission is snapshotted on each booking at creation, so later price changes do not rewrite past bookings.</li>
              <li>Walk-in bookings recorded by the venue owner carry no online payment and no commission.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<AlertTriangle size={22} color="#f59e0b" />} title="Cancellations" color="#f59e0b">
            <ul>
              <li><strong>Venue owners cannot cancel player bookings.</strong> If an emergency prevents hosting, contact support.</li>
              <li>Administrator cancellations give the player a 100% refund and record a reason.</li>
              <li>Pending bookings that remain underfilled when the slot passes are cancelled and fully refunded automatically.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<Clock size={22} color="#3b82f6" />} title="Booking confirmation" color="#3b82f6">
            <ul>
              <li>Online bookings start as pending until payment is captured and the turf reaches {CONFIRM_PLAYERS} players.</li>
              <li>Confirmation is automatic per turf and slot — there is no manual approve button.</li>
              <li>Administrators can switch auto-confirmation off, in which case bookings stay pending.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<CreditCard size={22} color="#8b5cf6" />} title="Withdrawals" color="#8b5cf6">
            <ul>
              <li>Request one withdrawal per IST calendar month from your dashboard.</li>
              <li>The available amount is confirmed online gross minus recorded commission and already settled amounts.</li>
              <li>Requests move through Pending, Processing, and Completed or Rejected. Bank transfer happens outside Sportferry.</li>
            </ul>
          </InstructionCard>

          <InstructionCard icon={<Building2 size={22} color="#06b6d4" />} title="Venue management" color="#06b6d4">
            <ul>
              <li>Keep venue details, photos, amenities, turf counts, and pricing current. New venues require admin approval before going public.</li>
              <li>Use Offline Booking for a walk-in group of exactly 12 players; it blocks the whole turf for the slot.</li>
              <li>Block a turf for maintenance, private use, or a tournament only when it has no live bookings that date.</li>
              <li>A venue cannot be deleted while it has live bookings.</li>
            </ul>
          </InstructionCard>
        </div>
      )}
    </div>
  );
}

function InstructionCard({ icon, title, color, children }) {
  return (
    <div className="glass-morphism" style={{ padding: '28px', borderLeft: `4px solid ${color}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <div style={{ padding: '8px', background: `${color}15`, borderRadius: '10px' }}>{icon}</div>
        <h3 style={{ fontSize: '18px', fontWeight: '700' }}>{title}</h3>
      </div>
      <div style={{ color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' }}>
        {children}
      </div>
      <style jsx>{`
        ul { margin: 0; padding-left: 20px; }
        li { margin-bottom: 8px; }
        li:last-child { margin-bottom: 0; }
      `}</style>
    </div>
  );
}
