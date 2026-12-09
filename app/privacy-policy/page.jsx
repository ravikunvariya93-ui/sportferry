import Link from 'next/link';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';

export const metadata = {
  title: 'Privacy Policy | Sportferry',
  description: 'What Sportferry collects, how it is used, and who can see it.',
};

const sectionStyle = { padding: '24px', borderRadius: '18px' };
const headingStyle = { fontSize: '20px', fontWeight: 700, marginBottom: '10px' };
const bodyStyle = { color: 'var(--muted)', fontSize: '14px', lineHeight: '1.8' };
const linkStyle = { color: 'var(--primary)' };

export default function PrivacyPolicyPage() {
  return (
    <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <h1 style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.5px' }}>Privacy Policy</h1>
      <p style={bodyStyle}>
        This policy explains what Sportferry stores when you discover venues, book a slot, or list a ground,
        and who can see that information.
      </p>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Information we collect</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Account details: name, username, email, phone, optional city, role, and a bcrypt-hashed password. Google sign-in links to the existing account with the same verified email.</li>
          <li>Booking details: venue, IST date, slot, sport, booking type, player count, turf, side, status, payment references, and cancellation or refund records.</li>
          <li>Vendor details: bank account information for payouts and venue document images stored with Vercel Blob.</li>
          <li>Location: if you allow location access, coordinates are reverse-geocoded through OpenStreetMap Nominatim to derive a city. The city is saved locally and optionally on your profile; raw coordinates are not stored on your account.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>How we use it</h2>
        <p style={bodyStyle}>
          We use this information to create and manage bookings, show live availability, process payments and
          refunds, review venue listings, answer support requests, and prevent abuse of the platform.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Who can see it</h2>
        <ul style={{ ...bodyStyle, paddingLeft: '20px' }}>
          <li>Payments are handled by Razorpay. Card details are collected by Razorpay and are not stored by Sportferry.</li>
          <li>The venue owner and administrators can see the player name and email attached to a booking so they can host the game and check players in. Mobile numbers are not shown to venue owners.</li>
          <li>Public availability shows counts and status only. Signed-in visitors can also see player names and profile links.</li>
          <li>The signed-in <Link href="/players" style={linkStyle}>Players</Link> directory shows names and cities only for players who have set a city. Email, phone, role and booking details are not shown there.</li>
          <li>E-tickets are restricted to the customer, the venue owner, and administrators. A QR code is available for confirmed bookings.</li>
        </ul>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Your choices</h2>
        <p style={bodyStyle}>
          You can update your name, phone and city, change your password, or delete your account from your{' '}
          <Link href="/profile" style={linkStyle}>profile</Link>. Account deletion asks for password confirmation,
          cannot be completed while you own a venue, and removes your bookings and account. Cancellation and refund
          rules are described in the{' '}
          <Link href="/cancellation-policy" style={linkStyle}>Cancellation &amp; Refund Policy</Link>.
        </p>
      </section>

      <section className="glass-morphism" style={sectionStyle}>
        <h2 style={headingStyle}>Contact</h2>
        <p style={bodyStyle}>
          Questions about your data? Email <a href={`mailto:${SUPPORT_EMAIL}`} style={linkStyle}>{SUPPORT_EMAIL}</a>
          {' '}or call <a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} style={linkStyle}>{SUPPORT_PHONE}</a>.
          You can also use the <Link href="/contact" style={linkStyle}>Contact page</Link>.
        </p>
      </section>
    </div>
  );
}
