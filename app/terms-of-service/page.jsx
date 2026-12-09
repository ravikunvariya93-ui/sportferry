import Link from 'next/link';
import { COMMISSION_PERCENT, SUPPORT_EMAIL } from '@/lib/constants';
import { CONFIRM_PLAYERS } from '@/lib/capacity';

export const metadata = {
  title: 'Terms of Service | Sportferry',
  description: 'The rules for using Sportferry to book sports venues or list your ground.',
};

const sectionStyle = { padding: '24px', borderRadius: '18px' };
const headingStyle = { fontSize: '20px', fontWeight: 700, marginBottom: '10px' };
const bodyStyle = { color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' };
const linkStyle = { color: 'var(--primary)' };

export default function TermsOfServicePage() {
  return (
    <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.5px' }}>Terms of Service</h1>
      <p style={bodyStyle}>
        By using Sportferry you agree to these terms and to the{' '}
        <Link href="/instructions" style={linkStyle}>Platform Guidelines</Link>.
      </p>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Your account</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Provide accurate details and keep your credentials private. You are responsible for activity on your account.</li>
          <li>Only one account is allowed per email address. Google sign-in links to the existing account with the same verified email.</li>
          <li>Accounts used for abuse, harassment, or false bookings may be blocked by an administrator.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Bookings and payments</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Bookable slots are one hour long, run from 06:00 to 23:00 IST, and cannot be in the past.</li>
          <li>SOLO is 1–2 players, TEAM is 4–6, and GROUP is exactly 12 players for a whole turf.</li>
          <li>An online booking first creates a payment hold. It becomes a real booking only after payment is captured; unpaid holds are removed after 15 minutes.</li>
          <li>A booking is confirmed automatically when its turf and slot reach {CONFIRM_PLAYERS} players in total, in any split. Administrators can switch this automation off, in which case bookings stay pending.</li>
          <li>Prices, amenities, and availability are set by the venue owner. The server recalculates the final charge at checkout using the rate for the selected slot.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Pricing and commission</h2>
        <p style={bodyStyle}>
          The venue&apos;s hourly rate is the price of one full six-player side. A booking is charged that rate
          in proportion to its player count, after any venue discount and active offer. All prices are in INR.
          Sportferry records a {COMMISSION_PERCENT}% commission on confirmed online bookings; walk-in bookings recorded
          by the venue owner do not carry a platform payment or commission.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Cancellations and refunds</h2>
        <p style={bodyStyle}>
          Player cancellations follow the time-based tiers in the{' '}
          <Link href="/cancellation-policy" style={linkStyle}>Cancellation &amp; Refund Policy</Link>. Cancellation
          is blocked after the slot starts. A booking that stays underfilled until its slot passes is cancelled
          automatically and fully refunded; this is not a separate no-show penalty.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Venue owners</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Venue listings are reviewed by Sportferry before becoming public. Details, pricing, and turf counts must be kept accurate.</li>
          <li>Owners must honour confirmed bookings. They cannot cancel a player booking themselves; contact support if an emergency prevents hosting.</li>
          <li>Withdrawals may be requested once per calendar month and are reviewed by administrators. Bank transfer happens outside the platform.</li>
          <li>A venue cannot be deleted while it has live bookings.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Contact</h2>
        <p style={bodyStyle}>
          For help with a booking or an account, visit the{' '}
          <Link href="/help-center" style={linkStyle}>Help Center</Link> or the{' '}
          <Link href="/contact" style={linkStyle}>Contact page</Link>. You can also email {SUPPORT_EMAIL}.
        </p>
      </section>
    </div>
  );
}
