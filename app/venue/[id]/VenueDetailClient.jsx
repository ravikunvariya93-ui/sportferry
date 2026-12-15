'use client';

import React, { useState, useEffect } from 'react';
import { apiFetch } from '@/lib/clientApi';
import { MapPin, Clock, CheckCircle, Navigation, Zap, Shield, CalendarCheck, AlertCircle, Trophy, LayoutGrid, IndianRupee } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import styles from './VenueDetail.module.css';
import { SLOT_LABELS, isSlotLabelPast, formatToAMPM, parseSlot, istTodayISO, buildDateChips, formatDateDDMMYYYY } from '@/lib/ist';
import { PLAYERS_PER_SIDE, slotCapacityFor, allocateBooking, existingFromSlotStats, expandSeatRoster, blockReason, turfTabsForSlot } from '@/lib/capacity';
import { distanceLabelFor, hasCoords, mapsEmbedUrl, mapsDirectionsUrl } from '@/lib/geo';
import { useUserCoords } from '@/lib/location';
import { displayPriceFor, priceForPlayers } from '@/lib/pricing';
import { formatINR, initialsOf, titleCase } from '@/lib/format';
import { bookingSelectionFromParams, preferredTeamFromParams, normalizePlayerNames } from '@/lib/bookingInput';

export default function VenueDetailClient({ venue }) {
  const { data: session } = useSession();
  const userCoords = useUserCoords();
  const router = useRouter();
  const searchParams = useSearchParams();

  // One match per turf → up to 6 players per side (12 total) per turf.
  const sideCapacity = PLAYERS_PER_SIDE;
  const slotCapacity = slotCapacityFor(venue.numberOfTurfs);
  const turfCount = Math.max(1, Number(venue.numberOfTurfs) || 1);
  const { finalPrice: price, basePrice, discountPct: discount } = displayPriceFor(venue, istTodayISO());
  const pricePerPlayer = Math.round(price / sideCapacity);
  const basePricePerPlayer = Math.round(basePrice / sideCapacity);
  // The server charges the rate for the actual date+slot (6–10 AM > weekend >
  // weekday). Keep the preview on the same function so it cannot drift.
  // The vendor's hourly rate is for one full 6-player side; the charge is
  // pro-rated by the booking's player count (₹1200 → ₹200/player).
  const priceFor = (dateISO, slotLabel, playersCount = 1) => {
    const times = parseSlot(slotLabel);
    return priceForPlayers(venue, dateISO || istTodayISO(), times?.startTime || '06:00', playersCount);
  };

  const toDDMMYYYY = formatDateDDMMYYYY;
  const dateOptions = React.useMemo(() => buildDateChips(30), []);

  // Each booking form owns its dates + slots + type + players + team.
  // Booking 1 is always visible; "Add More Slots" appends Booking 2, 3…
  const todayISO = istTodayISO;
  // Pre-select the date+slot when arriving from a "Games Near You" card
  // (/venue/[id]?date=YYYY-MM-DD&slot=<12h label | HH:mm>).
  const findSlotLabel = (raw) => {
    if (!raw) return null;
    if (SLOT_LABELS.includes(raw)) return raw;
    const m = /^(\d{2}):(\d{2})$/.exec(raw);
    if (m) {
      const start = formatToAMPM(`${m[1]}:${m[2]}`);
      return SLOT_LABELS.find(l => l.startsWith(`${start} `)) || null;
    }
    return null;
  };
  const paramDate = searchParams.get('date');
  const initialDate = paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : todayISO();
  const initialSlot = findSlotLabel(searchParams.get('slot'));
  const initialSelection = bookingSelectionFromParams({
    type: searchParams.get('type'),
    players: searchParams.get('players'),
  });
  const initialTeam = preferredTeamFromParams({ team: searchParams.get('team') });

  const newBookingForm = (
    selectedDate = todayISO(),
    selectedSlot = null,
    classification = initialSelection.classification,
    playersCount = initialSelection.playersCount,
    preferredTeam = initialTeam,
    playerNames = null,
  ) => ({
    key: Math.random().toString(36).slice(2),
    selectedDate, // one date per booking
    selectedSlot, // one slot per booking
    classification,
    playersCount,
    preferredTeam, // 'team1' | 'team2'
    playerNames: normalizePlayerNames(playerNames, playersCount, session?.user?.name || ''),
    viewTurf: null, // view-only turf tab; never sent to the server
  });
  const [bookingForms, setBookingForms] = useState(() => [newBookingForm(initialDate, initialSlot)]);
  const [busyByDate, setBusyByDate] = useState({}); // { 'YYYY-MM-DD': slotStats } (shared)
  const [bookingState, setBookingState] = useState('idle');
  const [bookingMessage, setBookingMessage] = useState('');
  const [bookingId, setBookingId] = useState(null);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [activeImg, setActiveImg] = useState(0); // gallery hero index

  // "Sign In to Book" stashes the current selections so the auth flow can
  // bring the player straight back to the booking/payment panel.
  const draftKey = `sportferry:booking:${String(venue._id)}`;
  useEffect(() => {
    const name = session?.user?.name;
    if (!name) return;
    setBookingForms(prev => prev.map(f => {
      const names = normalizePlayerNames(f.playerNames, f.playersCount, name);
      return names[0] === f.playerNames?.[0] ? f : { ...f, playerNames: names };
    }));
  }, [session?.user?.name]);

  useEffect(() => {
    if (searchParams.get('restore') !== '1') return;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved) && saved.length) {
          setBookingForms(saved.map(f => ({
            key: Math.random().toString(36).slice(2),
            selectedDate: /^\d{4}-\d{2}-\d{2}$/.test(f.selectedDate) ? f.selectedDate : initialDate,
            selectedSlot: f.selectedSlot || null,
            classification: f.classification || 'SOLO',
            playersCount: Math.max(1, Number(f.playersCount) || 1),
            preferredTeam: f.preferredTeam || 'team1',
            playerNames: normalizePlayerNames(f.playerNames, Math.max(1, Number(f.playersCount) || 1), session?.user?.name || ''),
          })));
        }
        sessionStorage.removeItem(draftKey);
      }
    } catch { /* a bad draft must never block the page */ }
    router.replace(`/venue/${venue._id}`);
  }, [searchParams, router, draftKey, initialDate, venue._id, session?.user?.name]);

  useEffect(() => {
    if (searchParams.get('restore') === '1' || !bookingForms[0]) return;
    const first = bookingForms[0];
    const current = new URLSearchParams(searchParams.toString());
    if (current.get('date') === first.selectedDate
      && (current.get('slot') || '') === (first.selectedSlot || '')
      && current.get('type') === first.classification
      && current.get('players') === String(first.playersCount)
      && current.get('team') === (first.preferredTeam === 'team2' ? '2' : '1')) return;
    const params = new URLSearchParams({
      date: first.selectedDate,
      type: first.classification,
      players: String(first.playersCount),
      team: first.preferredTeam === 'team2' ? '2' : '1',
    });
    if (first.selectedSlot) params.set('slot', first.selectedSlot);
    router.replace(`/venue/${venue._id}?${params.toString()}`, { scroll: false });
  }, [bookingForms, router, searchParams, venue._id]);

  const updateForm = (key, patch) => {
    setBookingForms(prev => prev.map(f => {
      if (f.key !== key) return f;
      const resetsView = ['selectedDate', 'selectedSlot', 'classification', 'playersCount']
        .some(k => Object.prototype.hasOwnProperty.call(patch, k));
      const next = { ...f, ...patch, ...(resetsView ? { viewTurf: null } : {}) };
      if (Object.prototype.hasOwnProperty.call(patch, 'playersCount') || Object.prototype.hasOwnProperty.call(patch, 'classification')) {
        next.playerNames = normalizePlayerNames(f.playerNames, next.playersCount, session?.user?.name || '');
      }
      return next;
    }));
  };

  /* ── Fetch slot availability for every date used by any booking ── */
  const usedDatesKey = [...new Set(bookingForms.map(f => f.selectedDate))].sort().join(',');
  useEffect(() => {
    const dates = usedDatesKey ? usedDatesKey.split(',') : [];
    const ctrls = dates.map(() => new AbortController());
    dates.forEach((iso, i) => {
      (async () => {
        try {
          const r = await apiFetch(`/api/venues/${venue._id}/availability?date=${iso}`, { signal: ctrls[i].signal });
          if (r.ok) {
            const d = await r.json();
            setBusyByDate(prev => ({ ...prev, [iso]: d.slotStats || {} }));
          }
        } catch (e) { if (e.name !== 'AbortError') console.error(e); }
      })();
    });
    return () => ctrls.forEach(c => c.abort());
  }, [usedDatesKey, venue._id]);

  const slots = SLOT_LABELS;

  const hasPassedFor = (slot, iso) => isSlotLabelPast(slot, iso);

  const toggleDateFor = (formKey, iso) => {
    setBookingState('idle');
    const form = bookingForms.find(f => f.key === formKey);
    if (!form || form.selectedDate === iso) return;
    // One date per booking — switching date clears the picked slot
    updateForm(formKey, { selectedDate: iso, selectedSlot: null });
  };

  const toggleSlotFor = (formKey, slot) => {
    setBookingState('idle');
    const form = bookingForms.find(f => f.key === formKey);
    if (!form) return;
    // One slot per booking — re-tap to deselect
    updateForm(formKey, { selectedSlot: form.selectedSlot === slot ? null : slot });
  };

  const addBookingForm = () => {
    setBookingState('idle');
    setBookingForms(prev => [...prev, newBookingForm()]);
  };

  const removeBookingForm = (key) => {
    setBookingState('idle');
    setBookingForms(prev => (prev.length > 1 ? prev.filter(f => f.key !== key) : prev));
  };

  // Flat list of picked date+slot cells — at most one per booking
  const allCells = bookingForms
    .filter(f => f.selectedSlot)
    .map(f => ({
      date: f.selectedDate, slot: f.selectedSlot,
      classification: f.classification, playersCount: f.playersCount,
      playerNames: f.playerNames,
      preferredSide: f.preferredTeam === 'team2' ? 2 : 1,
    }));

  /* ── Payment flow (multi-date + multi-slot) ── */
  const handleBook = async () => {
    if (!session) {
      sessionStorage.setItem(draftKey, JSON.stringify(bookingForms));
      const returnTo = `/venue/${venue._id}?restore=1`;
      router.push(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (!allCells.length) { setBookingState('error'); setBookingMessage('Select at least one date and slot.'); return; }
    setBookingState('loading');
    try {
      const r1 = await apiFetch('/api/payments/create-order', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ venueId: venue._id, selections: allCells, sport: venue.sportTypes[0] }),
      });
      const od = await r1.json();
      if (!r1.ok) { setBookingState('error'); setBookingMessage(od.message || 'Failed.'); return; }
      const rzp = new window.Razorpay({
        key: od.key_id, amount: od.amount, currency: od.currency, name: 'Sportferry',
        description: `Booking for ${venue.name}`, order_id: od.orderId,
        handler: async (res) => {
          setBookingState('loading'); setBookingMessage('Verifying…');
          const r2 = await apiFetch('/api/payments/verify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ razorpay_order_id: res.razorpay_order_id, razorpay_payment_id: res.razorpay_payment_id, razorpay_signature: res.razorpay_signature }),
          });
          const vd = await r2.json();
          if (r2.ok) { setBookingId(vd.bookingIds[0]); setBookingConfirmed(!!vd.confirmed); setBookingState('success'); }
          else { setBookingState('error'); setBookingMessage(vd.message || 'Verification failed.'); }
        },
        prefill: { name: od.customerName, email: od.customerEmail, contact: od.customerPhone },
        theme: { color: '#16a34a' },
        modal: { ondismiss: () => setBookingState('idle') },
      });
      rzp.open();
    } catch { setBookingState('error'); setBookingMessage('Something went wrong.'); }
  };

  const firstUpcomingFor = (iso) => slots.filter(s => !hasPassedFor(s, iso))[0];

  /* ── The server's allocation, mirrored locally so the preview is truthful ── */
  const allocFor = (form, iso, slotLabel) => {
    const stat = busyByDate[iso]?.[slotLabel];
    const existing = existingFromSlotStats(stat);
    const blockedTurfs = new Set((stat?.turfs || []).filter(t => t.blocked).map(t => t.turf));
    const alloc = allocateBooking({
      existingBookings: existing,
      playersCount: form.playersCount,
      classification: form.classification,
      turfCount,
      blockedTurfs,
      preferredSide: form.preferredTeam === 'team2' ? 2 : 1,
    });
    return { ...alloc, existing, stat };
  };

  /* ── BookMyShow-style lineup block for one date+slot cell ── */
  // animIdx staggers entrance so 2nd, 3rd… lineups cascade in visibly
  const renderLineup = (form, iso, slotLabel, isPreview, animIdx = 0) => {
    const stats = busyByDate[iso]?.[slotLabel] || { total: 0, joined: 0, pending: 0, turfs: [] };
    const turfMap = {};
    (stats.turfs || []).forEach(t => { turfMap[t.turf] = t; });
    const groupSlot = [...(stats.team1Slots || []), ...(stats.team2Slots || [])].find(s => s.type === 'GROUP');
    const isSelected = form.selectedSlot === slotLabel;
    const past = hasPassedFor(slotLabel, iso);
    const joined = stats.joined ?? stats.total ?? 0;
    const pending = stats.pending || 0;
    // The turf and side the server will place this booking on.
    const alloc = allocFor(form, iso, slotLabel);
    const allocatedTurf = alloc.turf || 1;
    const tabTurfs = turfTabsForSlot({ turfs: stats.turfs, turfCount, allocatedTurf });
    const activeTurf = tabTurfs.includes(form.viewTurf) ? form.viewTurf : allocatedTurf;
    const viewingOtherTurf = activeTurf !== allocatedTurf;
    const assignedKey = alloc.assignedSide === 2 ? 'team2' : alloc.assignedSide === 1 ? 'team1' : null;
    return (
      <div key={`${form.key}|${iso}|${slotLabel}`} className={styles.lineupEnter} style={{ padding: '20px 16px 16px', background: 'var(--background)', borderRadius: '16px', border: isPreview ? '1px dashed var(--glass-border)' : '1px solid var(--glass-border)', marginBottom: '12px', animationDelay: `${Math.min(animIdx, 6) * 110}ms` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Trophy size={16} color="#fbbf24" />
            <span style={{ fontSize: '14px', fontWeight: '800' }}>{slotLabel}</span>
            {isPreview && <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--muted)', background: 'var(--secondary)', padding: '3px 10px', borderRadius: '100px' }}>PREVIEW — tap a seat to add</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--primary)' }}>{joined}/{slotCapacity} JOINED</span>
            {pending > 0 && (
              <span style={{ fontSize: '11px', fontWeight: '800', color: '#b45309' }}>{pending} PAYMENT PENDING</span>
            )}
            {isSelected && (
              <button onClick={() => { updateForm(form.key, { selectedSlot: null }); setBookingState('idle'); }} title="Remove this slot"
                style={{ background: 'none', border: '1px solid var(--glass-border)', borderRadius: '8px', cursor: 'pointer', color: 'var(--muted)', fontSize: '12px', padding: '2px 8px', fontFamily: 'inherit' }}>✕</button>
            )}
          </div>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '12px' }}>{toDDMMYYYY(iso)}</div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', marginBottom: '18px', fontSize: '11px', color: 'var(--muted)', fontWeight: '600' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '18px', height: '16px', borderRadius: '5px 5px 3px 3px', border: '1.5px solid #16a34a', background: 'transparent', display: 'inline-block' }} /> Available
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '18px', height: '16px', borderRadius: '5px 5px 3px 3px', background: '#16a34a', border: '1.5px solid #16a34a', display: 'inline-block' }} /> Selected
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '18px', height: '16px', borderRadius: '5px 5px 3px 3px', background: '#d1d5db', border: '1.5px solid #d1d5db', display: 'inline-block' }} /> Booked
          </span>
          {pending > 0 && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '18px', height: '16px', borderRadius: '5px 5px 3px 3px', background: '#fbbf24', border: '1.5px solid #fbbf24', display: 'inline-block' }} /> Payment pending
            </span>
          )}
        </div>

        {(() => {
          const t = activeTurf;
          const ts = turfMap[t] || { turf: t, total: 0, joined: 0, pending: 0, team1: 0, team2: 0, team1Slots: [], team2Slots: [] };
          const turfBlocked = Boolean(ts.blocked);
          return (
            <div key={t} style={{ border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '0.5px' }}>TURF {t}{turfCount > 1 ? ` of ${turfCount}` : ''}</span>
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)' }}>
                  {ts.joined ?? ts.total ?? 0}/12{ts.pending ? ` · ${ts.pending} PAYMENT PENDING` : ''}
                </span>
              </div>
              {turfBlocked && (
                <div className={styles.turfBlockedNotice}>
                  {ts.blockReason || 'This turf is blocked by the venue owner.'}
                </div>
              )}
              {[
                { key: 'team1', label: 'TEAM A', color: '#16a34a', light: 'rgba(22,163,74,0.12)', count: ts.team1 || 0, slotsArr: ts.team1Slots || [], teamSize: ts.team1Size ?? null },
                { key: 'team2', label: 'TEAM B', color: '#3b82f6', light: 'rgba(59,130,246,0.12)', count: ts.team2 || 0, slotsArr: ts.team2Slots || [], teamSize: ts.team2Size ?? null },
              ].map((row, rowIdx) => {
                  // A team owns its side; the opposite side is reserved for a team of the same size.
                  const oppositeTeamSize = row.key === 'team1' ? ts.team2Size : ts.team1Size;
                  const isTeamSide = row.teamSize != null;
                  const isReserved = !row.slotsArr.length && oppositeTeamSize != null;
                  const turfFull = (ts.total || 0) >= sideCapacity * 2;
                  const displayCount = groupSlot ? sideCapacity : row.count;
                  const groupNames = Array.isArray(groupSlot?.playerNames) ? groupSlot.playerNames : [];
                  const displaySlots = groupSlot
                    ? Array(sideCapacity).fill({
                      ...groupSlot,
                      count: sideCapacity,
                      playerNames: row.key === 'team1' ? groupNames.slice(0, sideCapacity) : groupNames.slice(sideCapacity),
                    })
                    : row.slotsArr;
                  const isPreferred = form.classification === 'GROUP'
                    || (assignedKey ? assignedKey === row.key : form.preferredTeam === row.key);
                  const spotsToHighlight = !turfFull && !turfBlocked && !viewingOtherTurf && isSelected && isPreferred
                    ? (form.classification === 'GROUP' ? 6 : form.playersCount) : 0;
                  const sideLocked = turfBlocked || turfFull || isTeamSide
                    || (isReserved && !(form.classification === 'TEAM' && form.playersCount === oppositeTeamSize));
                  const seats = expandSeatRoster(displaySlots);
          let highlighted = 0;
          return (
            <React.Fragment key={row.key}>
            {rowIdx === 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '2px 0 16px' }}>
                <div style={{ flex: 1, height: '2px', background: 'var(--glass-border)' }} />
                <div style={{
                  width: '38px', height: '38px', borderRadius: '50%',
                  border: '2px solid var(--primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '10px', fontWeight: '900', color: 'var(--primary)',
                  background: 'var(--background)', flexShrink: 0,
                }}>VS</div>
                <div style={{ flex: 1, height: '2px', background: 'var(--glass-border)' }} />
              </div>
            )}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: '900', letterSpacing: '1px', color: row.color }}>{row.label}</span>
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--muted)' }}>{displayCount}/{sideCapacity}</span>
              </div>
              {(isTeamSide || isReserved || turfFull) && (
                <div style={{ fontSize: '10px', fontWeight: '800', color: row.color, textAlign: 'center', marginTop: '-2px', marginBottom: '8px' }}>
                  {turfFull ? 'TURF FULL' : isTeamSide ? `TEAM OF ${row.teamSize}` : `RESERVED FOR ${oppositeTeamSize}-PLAYER TEAM`}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                {[...Array(sideCapacity)].map((_, i) => {
                  const p = seats[i];
                  if (p) {
                    const seatStyle = {
                      width: '46px', height: '44px', borderRadius: '10px 10px 6px 6px',
                      background: '#d1d5db', border: '1.5px solid #d1d5db', color: '#6b7280',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '14px', fontWeight: '800', textDecoration: 'none',
                    };
                    // No user id (anonymous visitor) — a plain seat, not a link.
                    const pendingSeatStyle = p.paymentPending
                      ? { ...seatStyle, background: '#fbbf24', borderColor: '#fbbf24', color: '#78350f' }
                      : seatStyle;
                    const seatLabel = p.paymentPending ? 'P'
                      : (p.seatName ? String(p.seatName).trim().split(/\s+/)[0].slice(0, 9) : null);
                    const labelStyle = p.seatName && !p.paymentPending ? { ...pendingSeatStyle, fontSize: '10px', fontWeight: '700' } : pendingSeatStyle;
                    if (!p.userId) {
                      return (
                        <div key={i} title={p.paymentPending ? 'Payment pending' : (p.seatName || p.name)} style={labelStyle}>
                          {seatLabel || initialsOf(p.name, 'B')}
                        </div>
                      );
                    }
                    return (
                      <Link key={i} href={`/profile/${p.userId}`} title={p.paymentPending ? 'Payment pending' : (p.seatName || p.name)}
                        onClick={(e) => e.stopPropagation()}
                        style={labelStyle}>
                        {seatLabel || initialsOf(p.name, 'M')}
                      </Link>
                    );
                  }
                  const isMySeat = !past && highlighted < spotsToHighlight;
                  if (isMySeat) highlighted++;
                  return (
                    <button key={i} title={isMySeat ? 'Your seat' : `${row.label} seat ${i + 1}`}
                      disabled={past || sideLocked} className={isMySeat ? styles.seatPop : undefined}
                              onClick={() => {
                                if (past || sideLocked) return;
                                // BMS-style: tapping a seat picks this slot (one slot per booking)
                                updateForm(form.key, { preferredTeam: row.key, selectedSlot: slotLabel });
                                setBookingState('idle');
                              }}
                      style={{
                        width: '46px', height: '44px', borderRadius: '10px 10px 6px 6px',
                        border: `1.5px solid ${row.color}`,
                        background: isMySeat ? row.color : 'transparent',
                        color: isMySeat ? 'white' : row.color,
                        fontSize: '13px', fontWeight: '800', cursor: past || sideLocked ? 'not-allowed' : 'pointer',
                        opacity: past ? 0.4 : sideLocked ? 0.45 : 1, fontFamily: 'inherit',
                        boxShadow: isMySeat ? `0 3px 10px ${row.light}` : 'none',
                      }}>
                      {isMySeat ? '✓' : i + 1}
                    </button>
                  );
                })}
              </div>
              {displaySlots.length > 0 && (
                <div style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '6px', textAlign: 'center' }}>
                  {[...new Set(displaySlots.flatMap(s => (
                    Array.isArray(s.playerNames) && s.playerNames.some(Boolean)
                      ? s.playerNames.filter(Boolean)
                      : [s.name]
                  )))].filter(Boolean).join(', ')}
                </div>
              )}
            </div>
            </React.Fragment>
          );
        })}
            </div>
          );
        })()}

        <div style={{ borderTop: '1px dashed var(--glass-border)', paddingTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
            {isSelected
              ? `${form.playersCount} seat${form.playersCount > 1 ? 's' : ''} • ${assignedKey === 'team2' ? 'Team B' : assignedKey === 'team1' ? 'Team A' : ''}`
              : 'Tap an available seat to pick your side'}
          </span>
          <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--primary)' }}>{formatINR(priceFor(iso, slotLabel, form.playersCount))}<span style={{ fontWeight: '400', color: 'var(--muted)' }}> total</span></span>
        </div>
      </div>
    );
  };

  const mapQ = encodeURIComponent(`${venue.area}, ${venue.city}, Sports`);
  const hasLoc = hasCoords(venue.location);
  const distanceLabel = distanceLabelFor(venue, userCoords);
  const mapSrc = hasLoc
    ? mapsEmbedUrl(venue.location.lat, venue.location.lng, 16)
    : `https://maps.google.com/maps?width=100%25&height=600&hl=en&q=${mapQ}&t=&z=14&ie=UTF8&iwloc=B&output=embed`;
  const directionsUrl = hasLoc
    ? mapsDirectionsUrl(venue.location.lat, venue.location.lng, userCoords)
    : null;
  const total = allCells.reduce((s, c) => s + priceFor(c.date, c.slot, c.playersCount || 1), 0);
  const hasBlockedCell = bookingForms.some(f => {
    if (!f.selectedSlot) return false;
    const alloc = allocFor(f, f.selectedDate, f.selectedSlot);
    const stat = busyByDate[f.selectedDate]?.[f.selectedSlot];
    return Boolean(alloc.error) || (stat?.total || 0) >= slotCapacity;
  });

  return (
    <div className={styles.page}>

      {/* ════════ HERO ════════ */}
      <section className={styles.hero}>
        <img className={styles.heroImg} src={venue.images?.[activeImg] || venue.images?.[0] || 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&q=80&w=1600'} alt={venue.name} />
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <div className={styles.heroBadges}>
            {venue.sportTypes.map(s => (
              <span key={s} className={styles.badge} style={{ background: 'var(--primary)', color: 'white' }}>{s}</span>
            ))}
            <span className={styles.badge} style={{ background: 'rgba(255,255,255,0.15)', color: 'white', backdropFilter: 'blur(8px)' }}>⭐ {Number(venue.rating || 4.5).toFixed(1)}</span>
          </div>
          <h1 className={styles.heroTitle}>{venue.name}</h1>
          <div className={styles.heroMeta}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={16} /> {venue.area}, {venue.city}
              {distanceLabel && (directionsUrl ? (
                <a href={directionsUrl} target="_blank" rel="noopener noreferrer" title="Get directions in Google Maps" style={{ color: '#bbf7d0', fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'underline', textUnderlineOffset: '2px' }}>· {distanceLabel}</a>
              ) : (
                <span style={{ color: '#bbf7d0', fontWeight: 700, whiteSpace: 'nowrap' }}>· {distanceLabel}</span>
              ))}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Clock size={16} /> 6 AM – 12 AM</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><LayoutGrid size={16} /> {venue.numberOfTurfs || 1} Turf{(venue.numberOfTurfs || 1) !== 1 ? 's' : ''}{venue.turfSize ? ` · ${venue.turfSize}` : ''}</span>
          </div>
        </div>
        {/* Gallery thumbnails */}
        {(venue.images?.length || 0) > 1 && (
          <div style={{ position: 'absolute', top: '12px', right: '12px', display: 'flex', gap: '8px' }}>
            {venue.images.map((src, i) => (
              <button key={src + i} onClick={() => setActiveImg(i)} title={`Photo ${i + 1}`}
                style={{
                  border: activeImg === i ? '2px solid white' : '2px solid transparent',
                  borderRadius: '10px', overflow: 'hidden', cursor: 'pointer', padding: 0,
                  opacity: activeImg === i ? 1 : 0.75, background: 'none',
                }}>
                <img src={src} alt="" style={{ width: '56px', height: '40px', objectFit: 'cover', display: 'block' }} />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ════════ INFO + BOOKING ════════ */}
      <div className={styles.layout}>
        <main className={styles.infoCol}>

          <div className={styles.card}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '14px' }}>About {venue.name}</h2>
            <p style={{ color: 'var(--muted)', lineHeight: '1.8', fontSize: '15px', marginBottom: '18px' }}>
              Welcome to <strong style={{ color: 'var(--foreground)' }}>{venue.name}</strong> in {venue.area}. Top-tier {venue.sportTypes[0]} with professional-grade surfaces and floodlights for night play — perfect for casual matches, corporate events, or tournaments.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', marginBottom: '6px', fontSize: '14px' }}><Clock size={16} color="var(--primary)" /> Timing</div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Everyday: 6:00 AM – 11:59 PM</div>
              </div>
              <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', marginBottom: '6px', fontSize: '14px' }}><LayoutGrid size={16} color="var(--primary)" /> Turfs</div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>{venue.numberOfTurfs || 1} turf{(venue.numberOfTurfs || 1) !== 1 ? 's' : ''} — play more, wait less</div>
              </div>
              <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', marginBottom: '6px', fontSize: '14px' }}><IndianRupee size={16} color="var(--primary)" /> Price</div>
                <div style={{ color: 'var(--muted)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span>{formatINR(pricePerPlayer)} per player per hour</span>
                  {discount > 0 && (
                    <>
                      <span style={{ textDecoration: 'line-through' }}>{formatINR(basePricePerPlayer)}</span>
                      <span style={{ background: '#ef4444', color: '#fff', padding: '1px 8px', borderRadius: '100px', fontSize: '11px', fontWeight: '800' }}>{discount}% OFF</span>
                    </>
                  )}
                </div>
              </div>
              <div style={{ padding: '16px', background: 'var(--background)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', marginBottom: '6px', fontSize: '14px' }}><Shield size={16} color="var(--primary)" /> Rules</div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Non-marking shoes only.</div>
              </div>
            </div>
          </div>

          <div className={styles.card}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '18px' }}>Amenities</h2>
            <div className={styles.amenitiesGrid}>
              {(venue.amenities?.length ? venue.amenities : ['Parking','Drinking Water','Restrooms','Floodlights','Seating Area','Equipment']).map(a => (
                <div key={a} className={styles.amenityItem}>
                  <CheckCircle size={18} color="var(--primary)" />
                  <span style={{ fontSize: '14px', fontWeight: '600' }}>{a}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.card}>
            <h2 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '12px' }}>Location</h2>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
              <div style={{ color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
                <Navigation size={16} /> {venue.address}, {venue.city}
                {distanceLabel && (directionsUrl ? (
                  <a href={directionsUrl} target="_blank" rel="noopener noreferrer" title="Get directions in Google Maps" style={{ color: 'var(--primary)', fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'underline', textUnderlineOffset: '2px' }}>· {distanceLabel}</a>
                ) : (
                  <span style={{ color: 'var(--primary)', fontWeight: 700, whiteSpace: 'nowrap' }}>· {distanceLabel}</span>
                ))}
              </div>
              {hasLoc && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--primary)', color: '#fff', padding: '9px 16px', borderRadius: '10px', fontSize: '13px', fontWeight: '700', textDecoration: 'none', whiteSpace: 'nowrap' }}
                >
                  <Navigation size={14} /> Get Directions
                </a>
              )}
            </div>
            <div style={{ height: '300px', borderRadius: '16px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
              <iframe width="100%" height="100%" frameBorder="0" scrolling="no" src={mapSrc}></iframe>
            </div>
          </div>

        </main>
        <aside className={styles.bookCol}>



      {/* ════════ BOOKING CARD ════════ */}
      <div className={`${styles.card} ${styles.bookingCard}`}>
        {bookingState === 'success' ? (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <div style={{ width: '72px', height: '72px', borderRadius: '50%', background: 'rgba(22,163,74,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <CalendarCheck size={36} color="var(--primary)" />
            </div>
            <h3 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '8px' }}>
              {bookingConfirmed ? 'Booking Confirmed!' : 'Payment received'}
            </h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '24px' }}>
              {bookingConfirmed
                ? `Ref: ${bookingId}`
                : `Ref: ${bookingId} — your spot is held. It confirms once enough players join this turf.`}
            </p>
            <button onClick={() => router.push('/bookings')} className={styles.bookBtn}>View My Bookings</button>
          </div>
        ) : (
          <>
            {/* Price header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div>
                <span style={{ fontSize: '13px', color: 'var(--muted)', marginRight: '4px' }}>From</span>
                <span style={{ fontSize: '28px', fontWeight: '800' }}>{formatINR(pricePerPlayer)}</span>
                <span style={{ fontSize: '14px', color: 'var(--muted)' }}> /player / hour</span>
                {discount > 0 && (
                  <>
                    <span style={{ fontSize: '15px', color: 'var(--muted)', textDecoration: 'line-through', marginLeft: '8px' }}>{formatINR(basePricePerPlayer)}</span>
                    <span style={{ marginLeft: '8px', background: '#ef4444', color: '#fff', padding: '2px 9px', borderRadius: '100px', fontSize: '12px', fontWeight: '800' }}>{discount}% OFF</span>
                  </>
                )}
              </div>
              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--primary)', background: 'rgba(22,163,74,0.1)', padding: '6px 14px', borderRadius: '100px' }}>Best Price</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Booking forms — Booking 1 first; "Add More Slots" appends Booking 2, 3… each with own date, type, players, slots, lineups */}
              {bookingForms.map((form, fi) => {
                const hasSlot = !!form.selectedSlot;
                const formSubtotal = hasSlot ? priceFor(form.selectedDate, form.selectedSlot, form.playersCount) : 0;
                return (
                <div key={form.key} className={styles.dateSectionEnter} style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '16px', borderRadius: '18px', border: '1.5px solid var(--glass-border)', background: 'var(--secondary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '15px', fontWeight: '800' }}>Booking {fi + 1}
                      <span style={{ color: 'var(--muted)', fontWeight: '400', fontSize: '12px' }}> • {hasSlot ? `${toDDMMYYYY(form.selectedDate)} • ${form.selectedSlot}` : 'no slot picked'} • {formatINR(formSubtotal)}</span>
                    </span>
                    {bookingForms.length > 1 && (
                      <button onClick={() => removeBookingForm(form.key)} title="Remove this booking"
                        style={{ background: 'none', border: '1px solid var(--glass-border)', borderRadius: '8px', cursor: 'pointer', color: 'var(--muted)', fontSize: '11px', padding: '4px 10px', fontFamily: 'inherit' }}>
                        Remove ✕
                      </button>
                    )}
                  </div>
              {/* Date — single pick, always DD-MM-YYYY (custom chips, no locale-dependent native picker) */}
              <div>
                <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block' }}>
                  Date <span style={{ color: 'var(--primary)' }}>{toDDMMYYYY(form.selectedDate)}</span>
                </label>
                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '6px', scrollbarWidth: 'thin' }}>
                  {dateOptions.map(o => {
                    const sel = form.selectedDate === o.iso;
                    return (
                      <button
                        key={o.iso}
                        onClick={() => toggleDateFor(form.key, o.iso)}
                        title={o.label}
                        style={{
                          flex: '0 0 auto', minWidth: '64px', padding: '10px 8px', borderRadius: '12px',
                          border: sel ? '1.5px solid var(--primary)' : '1px solid var(--glass-border)',
                          background: sel ? 'var(--primary)' : 'var(--background)',
                          color: sel ? 'white' : 'var(--foreground)',
                          cursor: 'pointer', fontFamily: 'inherit', textAlign: 'center',
                          transition: 'all 0.25s ease', transform: sel ? 'scale(1.05)' : 'scale(1)',
                        }}
                      >
                        <div style={{ fontSize: '11px', fontWeight: '700', opacity: sel ? 0.9 : 0.6 }}>{o.dayName}</div>
                        <div style={{ fontSize: '16px', fontWeight: '800' }}>{o.dayNum}{sel ? ' ✓' : ''}</div>
                        <div style={{ fontSize: '11px', fontWeight: '600', opacity: sel ? 0.9 : 0.6 }}>{o.monthShort}</div>
                        <div style={{ fontSize: '10px', fontWeight: '600', opacity: sel ? 0.85 : 0.55, marginTop: '2px' }}>{o.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Type + Players (per booking) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block' }}>Booking Type</label>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {['SOLO','TEAM','GROUP'].map(t => {
                      const isGroup = t === 'GROUP';
                      const hasPartialBookings = form.selectedSlot
                        ? ((busyByDate[form.selectedDate]?.[form.selectedSlot]?.total || 0) > 0)
                        : false;
                      const groupDisabled = isGroup && hasPartialBookings;

                      return (
                        <button key={t} 
                          disabled={groupDisabled}
                          onClick={() => {
                            updateForm(form.key, { classification: t, playersCount: t==='SOLO'?1:t==='TEAM'?4:12 });
                            setBookingState('idle');
                          }}
                          style={{ 
                            flex: 1, padding: '10px 0', borderRadius: '10px', fontSize: '12px', fontWeight: '700', 
                            cursor: groupDisabled ? 'not-allowed' : 'pointer', transition: 'all 0.2s',
                            background: form.classification===t ? 'var(--primary)' : 'var(--background)', 
                            color: form.classification===t ? 'white' : 'var(--foreground)',
                            border: form.classification===t ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                            opacity: groupDisabled ? 0.3 : 1
                          }}
                          title={groupDisabled ? "Group booking only available for completely empty slots" : ""}
                        >{titleCase(t)}</button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block' }}>Players</label>
                  <select value={form.playersCount} onChange={e => { updateForm(form.key, { playersCount: +e.target.value }); setBookingState('idle'); }}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', background: 'var(--background)', color: 'var(--foreground)', border: '1px solid var(--glass-border)', fontWeight: '600', fontSize: '14px' }}>
                    {form.classification==='SOLO' && [1,2].map(n=><option key={n} value={n}>{n}</option>)}
                    {form.classification==='TEAM' && [4,5,6].map(n=><option key={n} value={n}>{n}</option>)}
                    {form.classification==='GROUP' && <option value={12}>12</option>}
                  </select>
                </div>
              </div>

              {form.playersCount > 1 && (
                <div style={{ marginTop: '14px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '700', marginBottom: '8px', display: 'block' }}>Player names (optional)</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
                    {(form.playerNames || []).slice(0, form.playersCount).map((name, i) => (
                      <input
                        key={i}
                        value={name || ''}
                        placeholder={`Player ${i + 1}`}
                        aria-label={`Player ${i + 1} name`}
                        maxLength={60}
                        onChange={e => {
                          const names = normalizePlayerNames(form.playerNames, form.playersCount);
                          names[i] = e.target.value;
                          updateForm(form.key, { playerNames: names });
                        }}
                        style={{ width: '100%', padding: '10px', borderRadius: '10px', background: 'var(--background)', color: 'var(--foreground)', border: '1px solid var(--glass-border)', fontSize: '14px' }}
                      />
                    ))}
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '6px' }}>
                    Player 1 is prefilled from your profile. Leave any name blank if you don&apos;t want to add it.
                  </p>
                </div>
              )}

              {/* Slot grid (single pick) + lineup for this booking */}
              {(() => {
                const iso = form.selectedDate;
                const dayBusy = busyByDate[iso] || {};
                const sel = form.selectedSlot;
                const preview = sel || firstUpcomingFor(iso);
                const previewStats = dayBusy[preview] || { turfs: [] };
                const previewAlloc = allocFor(form, iso, preview);
                const allocatedTurf = previewAlloc.turf || 1;
                const formTabTurfs = turfTabsForSlot({ turfs: previewStats.turfs, turfCount, allocatedTurf });
                const activeTurf = formTabTurfs.includes(form.viewTurf) ? form.viewTurf : allocatedTurf;
                const viewingOtherTurf = activeTurf !== allocatedTurf;
                return (
                  <div style={{ padding: '14px', background: 'var(--background)', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Turfs</div>
                    <div className={styles.tabsRow} style={{ marginBottom: 12 }}>
                      {formTabTurfs.map((t) => {
                        const turfStat = (previewStats.turfs || []).find(x => Number(x.turf) === t) || {};
                        return (
                          <button
                            key={t}
                            type="button"
                            className={`${styles.tab} ${activeTurf === t ? styles.activeTab : ''}`}
                            onClick={() => updateForm(form.key, { viewTurf: t })}
                            title={turfStat.blocked ? (turfStat.blockReason || 'Turf blocked') : `View turf ${t}`}
                          >
                            Turf {t}{turfStat.blocked ? <span className={styles.turfTabBlocked}> · blocked</span> : null}
                          </button>
                        );
                      })}
                    </div>
                    {viewingOtherTurf && (
                      <div className={styles.turfViewNote}>
                        {previewAlloc.error
                          ? 'Viewing only — this slot cannot take this booking.'
                          : `Viewing Turf ${activeTurf} — booking will be placed on Turf ${allocatedTurf}.`}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontSize: '13px', fontWeight: '800' }}>
                        Slots <span style={{ color: 'var(--muted)', fontWeight: '400' }}>• pick 1</span>
                      </label>
                    </div>
                    <div className={styles.slotGrid}>
                      {slots.map(slot => {
                        const stats = dayBusy[slot] || { total: 0, joined: 0, pending: 0, turfs: [] };
                        const activeTurfStat = (stats.turfs || []).find(t => Number(t.turf) === activeTurf);
                        const activeJoined = activeTurfStat?.joined ?? activeTurfStat?.total ?? 0;
                        const hp = hasPassedFor(slot, iso);
                        const isSel = sel === slot;
                        // Same allocation the server runs — a slot can be
                        // partly booked yet unavailable for this booking.
                        const alloc = allocFor(form, iso, slot);
                        const reason = alloc.error
                          ? blockReason(alloc.existing, { playersCount: form.playersCount, classification: form.classification })
                          : null;
                        const groupBlocked = form.classification === 'GROUP' && stats.total > 0;
                        const dis = hp || groupBlocked || !!alloc.error;
                        const note = hp ? 'PASSED'
                          : groupBlocked ? 'NO FREE TURF'
                          : reason ? (form.classification === 'TEAM' ? 'TEAM SIZE' : 'TEAM ONLY')
                          : alloc.error ? 'FULL'
                          : `${activeJoined}/${PLAYERS_PER_SIDE * 2}`;
                        return (
                          <button key={slot} disabled={dis}
                            className={`${styles.slotBtn} ${isSel ? styles.slotBtnSelected : ''}`}
                            onClick={() => toggleSlotFor(form.key, slot)}
                            title={reason || (groupBlocked ? 'Group booking only available for completely empty slots' : '')}>
                            {slot.split(' – ')[0]}
                            <span style={{ fontSize: '10px', marginTop: '1px', opacity: 0.9 }}>– {slot.split(' – ')[1]}</span>
                            <span style={{ fontSize: '9px', marginTop: '3px', opacity: 0.6 }}>{note}</span>
                          </button>
                        );
                      })}
                    </div>
                    {/* Lineup for the picked slot (preview of first upcoming if none picked yet) */}
                    {preview && (
                      <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {renderLineup(form, iso, preview, !sel, 0)}
                      </div>
                    )}
                  </div>
                );
              })()}
                </div>
                );
              })}

              {/* Add More Slots — appends Booking 2, 3… with its own date, type, players, slots, lineups */}
              <button onClick={addBookingForm}
                style={{
                  width: '100%', padding: '14px', borderRadius: '14px',
                  border: '1.5px dashed var(--primary)', background: 'rgba(22,163,74,0.06)',
                  color: 'var(--primary)', fontSize: '14px', fontWeight: '800', cursor: 'pointer', fontFamily: 'inherit',
                }}>
                + Add More Slots (Booking {bookingForms.length + 1})
              </button>

            </div>

            {/* Total — per-booking breakdown + grand total */}
            <div style={{ margin: '20px 0', padding: '16px', background: 'var(--background)', borderRadius: '14px', border: '1px dashed var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {bookingForms.map((f, i) => {
                if (!f.selectedSlot) return null;
                return (
                  <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--muted)' }}>
                    <span>Booking {i + 1}: {toDDMMYYYY(f.selectedDate)} • {f.selectedSlot} • {f.playersCount}p</span>
                    <span style={{ fontWeight: '700', color: 'var(--foreground)' }}>{formatINR(priceFor(f.selectedDate, f.selectedSlot, f.playersCount))}</span>
                  </div>
                );
              })}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px dashed var(--glass-border)', paddingTop: '8px' }}>
                <span style={{ fontSize: '14px', color: 'var(--muted)' }}>{allCells.length} slot{allCells.length !== 1 ? 's' : ''} total</span>
                <span style={{ fontSize: '20px', fontWeight: '800' }}>{formatINR(total)}</span>
              </div>
            </div>

            {bookingState === 'error' && (
              <div style={{ display: 'flex', gap: '8px', background: 'rgba(239,68,68,0.08)', color: '#dc2626', padding: '12px', borderRadius: '12px', fontSize: '13px', marginBottom: '12px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} /> {bookingMessage}
              </div>
            )}

            <button onClick={handleBook} disabled={bookingState === 'loading' || hasBlockedCell} className={styles.bookBtn} style={hasBlockedCell ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}>
              {bookingState === 'loading' ? 'Processing…' : <><Zap size={18} fill="white" /> {session ? 'Book Now' : 'Sign In to Book'}</>}
            </button>
            {hasBlockedCell && (
              <p style={{ textAlign: 'center', fontSize: '12px', color: '#dc2626', marginTop: '10px' }}>The selected slot is full or unavailable. Pick another slot.</p>
            )}
            <p style={{ textAlign: 'center', fontSize: '11px', color: 'var(--muted)', marginTop: '12px' }}>🔒 Secure payment via Razorpay</p>
          </>
        )}
      </div>
        </aside>
      </div>
    </div>
  );
}
