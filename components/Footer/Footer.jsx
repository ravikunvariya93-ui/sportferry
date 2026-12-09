import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Play } from 'lucide-react';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '@/lib/constants';
import styles from './Footer.module.css';

const SUPPORT_LINKS = [
  { href: '/privacy-policy', label: 'Privacy Policy' },
  { href: '/terms-of-service', label: 'Terms of Service' },
  { href: '/cancellation-policy', label: 'Cancellation Policy' },
  { href: '/help-center', label: 'Help Center' },
  { href: '/instructions', label: 'Instructions' },
];

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.photoOverlay} aria-hidden="true" />
      <div className={styles.glowOne} aria-hidden="true" />
      <div className={styles.glowTwo} aria-hidden="true" />
      <div className={styles.texture} aria-hidden="true" />

      <div className={styles.inner}>
        <section className={`${styles.panel} ${styles.brandPanel}`}>
          <div className={styles.brandTop}>
            <span className={styles.logoChip}>
              <Image src="/logo-mark.png" alt="Sportferry" width={44} height={44} className={styles.brandLogo} />
            </span>
            <span className={styles.badge}>Play sports, together</span>
          </div>
          <h2 className={styles.brandName}>SPORTFERRY</h2>
          <p className={styles.desc}>
            Simplifying sports venue bookings. Discover, book, and play at the best turfs and courts in your city.
          </p>
          <Link href="/play-now" className={styles.cta}>
            <Play size={16} fill="currentColor" /> Find a game <ArrowUpRight size={16} />
          </Link>
        </section>

        <nav className={`${styles.panel} ${styles.linkPanel}`} aria-label="Support">
          <h3 className={styles.colTitle}>Support</h3>
          <ul className={styles.list}>
            {SUPPORT_LINKS.map(({ href, label }) => (
              <li key={href}><Link href={href} className={styles.link}>{label}</Link></li>
            ))}
            <li><a href={`mailto:${SUPPORT_EMAIL}`} className={styles.link}>Contact</a></li>
            <li><a href={`tel:${SUPPORT_PHONE.replace(/\s/g, '')}`} className={styles.link}>Call {SUPPORT_PHONE}</a></li>
          </ul>
        </nav>

        <section className={`${styles.panel} ${styles.ownerPanel}`}>
          <span className={styles.eyebrow}>Ground owners</span>
          <h3 className={styles.ownerTitle}>Fill your turf hours.</h3>
          <p className={styles.ownerDesc}>List your ground and let players find your next open slot.</p>
          <Link href="/list-your-ground" className={styles.outlineCta}>
            Get started <ArrowUpRight size={16} />
          </Link>
        </section>
      </div>

      <div className={styles.bottomWrap}>
        <div className={styles.bottom}>
          <p className={styles.copyright}>&copy; {new Date().getFullYear()} Sportferry Technologies Pvt Ltd. All rights reserved.</p>
          <p className={styles.credit}>
            Made in India by{' '}
            <a href="https://www.craftstacker.com/" target="_blank" rel="noopener noreferrer" className={styles.creditLink}>Craft Stacker</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
