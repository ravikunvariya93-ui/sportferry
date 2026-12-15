'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Clock, Ruler, Users, ArrowRight } from 'lucide-react';
import { formatSlotLabel, formatStartsIn, istHour, istTodayISO, minutesUntilSlot, slotStartInstant } from '@/lib/ist';
import { cityMatches, useSelectedCity, useUserCoords } from '@/lib/location';
import { distanceLabelFor } from '@/lib/geo';
import { displayPriceFor } from '@/lib/pricing';
import { formatINR } from '@/lib/format';
import { PLAYERS_PER_SIDE } from '@/lib/capacity';

function getDaypartWord() {
  const hour = istHour();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  return 'Tonight';
}

export default function TonightsGames({ venues, venueGames = {}, date }) {
  const daypart = getDaypartWord();
  const dateStr = date || istTodayISO();
  const nearbyCity = useSelectedCity();
  const userCoords = useUserCoords();
  const [nowMs, setNowMs] = useState(null);

  useEffect(() => {
    const update = () => setNowMs(Date.now());
    update();
    const timer = setInterval(update, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const inNext24Hours = (slot) => {
    if (nowMs === null) return true;
    const startsAt = slotStartInstant(slot.date || dateStr, slot.startTime).getTime();
    return startsAt >= nowMs && startsAt <= nowMs + 24 * 60 * 60 * 1000;
  };
  // A slot with no legal booking left (e.g. two equal teams filling both sides)
  // is not a game a player can join — don't advertise it on the home card.
  const slotsFor = (v) => (venueGames[v.id] || []).filter(slot => slot.bookable !== false && inNext24Hours(slot));
  const hasBookedGame = (v) => slotsFor(v).some(slot => slot.joined > 0);
  const turfBooked = (slot) => Math.max(0, ...(slot.turfPlayers || [slot.joined || 0]));
  const bestSlotFor = (slots) => slots.reduce(
    (a, b) => (turfBooked(b) > turfBooked(a) || (turfBooked(b) === turfBooked(a) && b.joined > a.joined) ? b : a),
    slots[0]
  );
  const games = venues
    .filter(v => slotsFor(v).length > 0)
    .sort((a, b) => {
      const ra = nearbyCity && cityMatches(a.city, nearbyCity) ? 0 : 1;
      const rb = nearbyCity && cityMatches(b.city, nearbyCity) ? 0 : 1;
      const sa = bestSlotFor(slotsFor(a));
      const sb = bestSlotFor(slotsFor(b));
      return Number(hasBookedGame(b)) - Number(hasBookedGame(a))
        || ra - rb || turfBooked(sb) - turfBooked(sa) || sb.joined - sa.joined;
    })
    .slice(0, 8);

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.5px' }}>
          Upcoming Games Near You
        </h2>
        <Link
          href="/explore"
          style={{
            display: 'flex', alignItems: 'center', gap: 4,
            color: 'var(--primary)', fontSize: 13, fontWeight: 700,
            textDecoration: 'none', whiteSpace: 'nowrap',
          }}
        >
          See All <ArrowRight size={14} />
        </Link>
      </div>

      {games.length === 0 ? (
        <div style={{ padding: '32px 20px', textAlign: 'center', background: 'var(--secondary)', border: '1px dashed var(--glass-border)', borderRadius: '16px', color: 'var(--muted)' }}>
          <Users size={34} style={{ opacity: 0.35, marginBottom: '10px' }} />
          <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--foreground)', marginBottom: '4px' }}>No games near you yet</div>
          <p style={{ fontSize: '13px', marginBottom: '18px' }}>Nothing lined up in the next few hours. Be the first to start a game.</p>
          <Link href="/explore" className="btn-primary" style={{ display: 'inline-block', padding: '11px 24px', borderRadius: '10px', fontSize: '14px', fontWeight: '600', textDecoration: 'none' }}>Find a venue</Link>
        </div>
      ) : (
      <div style={{ display: 'flex', gap: '14px', overflowX: 'auto', paddingBottom: '8px', scrollbarWidth: 'none' }}>
        {games.map((v) => {
          const slots = slotsFor(v);
          const bestSlot = bestSlotFor(slots);
          const slotDate = bestSlot.date || dateStr;
          const { startTime, endTime, spotsLeft, maxPlayers = 12, turfPlayers } = bestSlot;
          const perTurfMax = 2 * PLAYERS_PER_SIDE;
          const bookedCounts = turfPlayers?.length
            ? turfPlayers
            : Array.from(
              { length: Math.max(1, Math.round(maxPlayers / perTurfMax)) },
              (_, i) => (i === 0 ? maxPlayers - spotsLeft : 0),
            );
          const bestTurfIndex = bookedCounts.reduce(
            (best, count, i) => (count > bookedCounts[best] ? i : best),
            0
          );
          const turfCount = Math.max(0, perTurfMax - (bookedCounts[bestTurfIndex] || 0));
          const timeLabel = formatSlotLabel(startTime, endTime);
          const { finalPrice, basePrice, discountPct } = displayPriceFor(v, slotDate, startTime);
          const perPlayerPrice = Math.round(finalPrice / PLAYERS_PER_SIDE);
          const perPlayerBase = Math.round(basePrice / PLAYERS_PER_SIDE);
          const now = nowMs === null ? null : new Date(nowMs);
          const startsIn = now ? minutesUntilSlot(slotDate, startTime, now) : null;
          // Show the sport actually played here — the platform has no skill
          // level on a venue, so a "skill" badge would be invented.
          const sport = v.sportTypes?.[0] || 'Sport';
          const distanceLabel = distanceLabelFor(v, userCoords);
          const cardParams = new URLSearchParams({ date: slotDate, slot: timeLabel });
          if (bestSlot.join) {
            cardParams.set('type', bestSlot.join.classification);
            cardParams.set('players', String(bestSlot.join.playersCount));
            cardParams.set('team', String(bestSlot.join.side));
          }
          return (
            <Link
              key={v.id}
              href={`/venue/${v.id}?${cardParams.toString()}`}
              style={{
                flex: '0 0 280px', background: 'var(--secondary)',
                border: '1px solid var(--glass-border)', borderRadius: '16px',
                overflow: 'hidden', textDecoration: 'none', color: 'inherit',
                display: 'flex', flexDirection: 'column',
              }}
            >
              <div style={{ position: 'relative', height: 150, overflow: 'hidden' }}>
                <img
                  src={v.images?.[0] || 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&q=80&w=600'}
                  alt={v.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                {startsIn !== null && (
                  <span style={{
                    position: 'absolute', top: 10, left: 10,
                    background: 'rgba(22,163,74,0.95)', color: '#fff',
                    padding: '5px 12px', borderRadius: '100px',
                    fontSize: 13, fontWeight: 800, backdropFilter: 'blur(4px)',
                  }}>
                    Starts in {formatStartsIn(startsIn)}
                  </span>
                )}
                <span style={{
                  position: 'absolute', top: 10, right: 10,
                  display: 'flex', alignItems: 'center', gap: 6,
                  background: spotsLeft <= 3 ? 'rgba(239,68,68,0.95)' : 'rgba(22,163,74,0.95)',
                  color: '#fff',
                  padding: '6px 18px', borderRadius: '100px', minWidth: 96,
                  fontSize: 11, fontWeight: 800, lineHeight: 1.25, backdropFilter: 'blur(4px)',
                }}>
                  <Users size={14} style={{ flexShrink: 0 }} />
                  <span style={{ whiteSpace: 'nowrap' }}>{turfCount}/{perTurfMax}</span>
                </span>
                {discountPct > 0 && (
                  <span style={{
                    position: 'absolute', bottom: 10, right: 10,
                    background: '#ef4444', color: '#fff', padding: '3px 9px',
                    borderRadius: '100px', fontSize: 11, fontWeight: 800,
                  }}>
                    {discountPct}% OFF
                  </span>
                )}
              </div>

              <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>{v.name}</h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: 12.5, color: 'var(--muted)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} /> {v.area}, {v.city}
                    {distanceLabel && (
                      <span style={{ color: 'var(--primary)', fontWeight: 700, whiteSpace: 'nowrap' }}>· {distanceLabel}</span>
                    )}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} /> {timeLabel}
                  </span>
                  {v.turfSize && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Ruler size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} /> {v.turfSize}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: '5px' }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--primary)' }}>{formatINR(perPlayerPrice)}</span>
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>/player/hour</span>
                    {perPlayerPrice < perPlayerBase && <span style={{ fontSize: 12, color: 'var(--muted)', textDecoration: 'line-through' }}>{formatINR(perPlayerBase)}</span>}
                  </span>
                  <span style={{
                    fontSize: 11, fontWeight: 700, color: 'var(--primary)',
                    background: 'rgba(22,163,74,0.1)', padding: '3px 9px', borderRadius: '100px',
                  }}>
                    {sport}
                  </span>
                </div>

                <span style={{
                  display: 'block', textAlign: 'center',
                  background: 'var(--primary)', color: '#fff',
                  padding: '11px', borderRadius: '10px',
                  fontSize: 13, fontWeight: 800,
                }}>
                  Join Game
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      )}
    </section>
  );
}
