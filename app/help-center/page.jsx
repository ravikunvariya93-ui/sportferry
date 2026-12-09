import Link from 'next/link';
import { CONFIRM_PLAYERS } from '@/lib/capacity';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';

export const metadata = {
  title: 'Help Center | Sportferry',
  description: 'Answers about booking, payment, refunds, and hosting games on Sportferry.',
};

const sectionStyle = { padding: '24px', borderRadius: '18px' };
const headingStyle = { fontSize: '20px', fontWeight: 700, marginBottom: '10px' };
const bodyStyle = { color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' };
const linkStyle = { color: 'var(--primary)' };

export default function HelpCenterPage() {
  return (
    <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.5px' }}>Help Center</h1>
      <p style={bodyStyle}>Quick answers about games, payments, and venue listings. If you need a person, use the <Link href="/contact" style={linkStyle}>Contact page</Link>.</p>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Quick links</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li><Link href="/instructions" style={linkStyle}>Platform guidelines for players and venue owners</Link></li>
          <li><Link href="/cancellation-policy" style={linkStyle}>Cancellation and refund rules</Link></li>
          <li><Link href="/bookings" style={linkStyle}>Your bookings and e-tickets</Link></li>
          <li><Link href="/explore" style={linkStyle}>Find a venue</Link></li>
          <li><Link href="/list-your-ground" style={linkStyle}>List your ground</Link></li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>How do I book a slot?</h2>
        <p style={bodyStyle}>
          Pick a venue, choose a date and one-hour slot, then select Solo (1–2), Team (4–6), or Group (12 players
          for the whole turf). Online bookings are paid through Razorpay. The venue owner can record walk-in
          bookings directly.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Why is my game still pending?</h2>
        <p style={bodyStyle}>
          A turf confirms automatically when it reaches {CONFIRM_PLAYERS} players in total for that date and slot, in
          any split. Across multiple turfs the count is per turf. If the slot passes without enough players, the
          booking is cancelled and fully refunded. Administrators can switch auto-confirmation off, in which case
          bookings stay pending until an administrator acts.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Where is my refund?</h2>
        <p style={bodyStyle}>
          Open the booking in <Link href="/bookings" style={linkStyle}>My Bookings</Link>. A refund is marked as
          refunded only after Razorpay confirms completion. Failed attempts are retried automatically and the
          failure reason stays on the booking. Credit timing after that is controlled by the payment provider and
          your bank.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Can my venue owner cancel my booking?</h2>
        <p style={bodyStyle}>
          No. Venue owners cannot cancel player bookings themselves. If the venue cannot host the game, contact
          support; an administrator can cancel it with a full refund.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>I still need help</h2>
        <p style={bodyStyle}>
          Email <a href={`mailto:${SUPPORT_EMAIL}`} style={linkStyle}>{SUPPORT_EMAIL}</a> or call{' '}
          <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} style={linkStyle}>{SUPPORT_PHONE}</a>. Include your
          booking ID when the question is about a specific game.
        </p>
      </section>
    </div>
  );
}
