import Link from 'next/link';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';

export const metadata = {
  title: 'Cancellation Policy | Sportferry',
  description: 'Cancellation windows, refund amounts, and how refund status is shown on Sportferry.',
};

const sectionStyle = { padding: '24px', borderRadius: '18px' };
const headingStyle = { fontSize: '20px', fontWeight: 700, marginBottom: '10px' };
const bodyStyle = { color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' };
const linkStyle = { color: 'var(--primary)' };

const tiers = [
  { window: '24 hours or more before the slot', refund: '100% refund' },
  { window: '12 to 24 hours before the slot', refund: '50% refund' },
  { window: 'Less than 12 hours before the slot', refund: 'No refund' },
  { window: 'After the slot has started', refund: 'Cancellation blocked' },
];

export default function CancellationPolicyPage() {
  return (
    <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.5px' }}>Cancellation &amp; Refund Policy</h1>
      <p style={bodyStyle}>
        Refund eligibility is calculated from the exact IST start time of your slot. The rules below apply to
        online bookings; walk-in bookings recorded by a venue owner do not involve a platform payment.
      </p>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Player cancellations</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          {tiers.map(({ window, refund }) => (
            <li key={window}><strong style={{ color: 'var(--foreground)' }}>{window}:</strong> {refund}</li>
          ))}
        </ul>
        <p style={bodyStyle}>
          A multi-slot purchase is cancelled slot by slot. The refund amount is calculated per booking, and
          cancellation is only possible before the slot starts.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Bookings that stay underfilled</h2>
        <p style={bodyStyle}>
          A booking stays pending until its turf reaches eight players. If the slot starts without reaching that
          threshold, the booking is automatically cancelled and fully refunded. This happens on the read paths
          that display bookings; it does not need a scheduled job.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Payment holds</h2>
        <p style={bodyStyle}>
          An unpaid online booking is a temporary hold, not a confirmed place. Holds older than 15 minutes are
          deleted. If a payment is captured after its hold has expired, Sportferry refunds that payment instead of
          leaving you with a booking the venue cannot see.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Venue owner and admin cancellations</h2>
        <p style={bodyStyle}>
          Venue owners cannot cancel a player booking themselves. If a venue cannot host a game, contact support;
          an administrator can cancel the booking with a 100% refund. Admin-initiated cancellations are recorded
          with a reason.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>How refunds are shown</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li><strong style={{ color: 'var(--foreground)' }}>Refund pending:</strong> the refund has been requested but Razorpay has not completed it.</li>
          <li><strong style={{ color: 'var(--foreground)' }}>Refund failed:</strong> the attempt did not go through. Sportferry retries failed refunds automatically and keeps the failure reason on the booking.</li>
          <li><strong style={{ color: 'var(--foreground)' }}>Refunded:</strong> shown only once Razorpay confirms completion.</li>
          <li>Walk-in bookings have no monetary refund through Sportferry.</li>
        </ul>
        <p style={bodyStyle}>
          We do not promise a fixed credit date: once Razorpay accepts a refund, the time it reaches your original
          payment method is controlled by the payment provider and your bank.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Questions</h2>
        <p style={bodyStyle}>
          Check the status in <Link href="/bookings" style={linkStyle}>My Bookings</Link>. If something looks wrong,
          email <a href={`mailto:${SUPPORT_EMAIL}`} style={linkStyle}>{SUPPORT_EMAIL}</a>, call{' '}
          <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} style={linkStyle}>{SUPPORT_PHONE}</a>, or use the{' '}
          <Link href="/contact" style={linkStyle}>Contact page</Link> with your booking ID.
        </p>
      </section>

      <div style={{ textAlign: 'center', paddingBottom: '20px' }}>
        <Link href="/bookings" className="btn-primary" style={{ display: 'inline-block', padding: '12px 28px', borderRadius: '12px', fontWeight: 600 }}>
          Back to My Bookings
        </Link>
      </div>
    </div>
  );
}
