import Link from 'next/link';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';

export const metadata = {
  title: 'Contact | Sportferry',
  description: 'Contact Sportferry support about bookings, refunds, or listing your venue.',
};

const sectionStyle = { padding: '24px', borderRadius: '18px' };
const headingStyle = { fontSize: '20px', fontWeight: 700, marginBottom: '10px' };
const bodyStyle = { color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' };
const linkStyle = { color: 'var(--primary)' };

export default function ContactPage() {
  return (
    <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.5px' }}>Contact Us</h1>
      <p style={bodyStyle}>
        Use this page when you need the Sportferry team to look at a specific booking, payment, or venue listing.
      </p>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Reach us</h2>
        <p style={bodyStyle}>
          Email <a href={`mailto:${SUPPORT_EMAIL}`} style={linkStyle}>{SUPPORT_EMAIL}</a>
          {' '}or call <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} style={linkStyle}>{SUPPORT_PHONE}</a>.
        </p>
        <p style={bodyStyle}>
          Include the booking ID for a game question, the venue name for a listing question, and your registered
          email if the issue is about an account.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>What support can help with</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>A booking that did not confirm or a slot that was cancelled unexpectedly</li>
          <li>Payment captures, refund status, and failed refund retries</li>
          <li>Account access, profile updates, and blocked accounts</li>
          <li>Venue approval, pricing, turf blocks, and payout questions</li>
        </ul>
        <p style={bodyStyle}>
          Venue owners can also raise a support ticket from their vendor dashboard. Players can use the email or
          phone details above.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Before you write</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Check <Link href="/bookings" style={linkStyle}>My Bookings</Link> for the live booking and refund status.</li>
          <li>Read the <Link href="/cancellation-policy" style={linkStyle}>Cancellation &amp; Refund Policy</Link> for refund eligibility.</li>
          <li>Browse the <Link href="/help-center" style={linkStyle}>Help Center</Link> for common answers.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Other pages</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li><Link href="/instructions" style={linkStyle}>Platform Guidelines</Link></li>
          <li><Link href="/privacy-policy" style={linkStyle}>Privacy Policy</Link></li>
          <li><Link href="/terms-of-service" style={linkStyle}>Terms of Service</Link></li>
          <li><Link href="/list-your-ground" style={linkStyle}>List your ground</Link></li>
        </ul>
      </section>
    </div>
  );
}
