'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/clientApi';
import { ArrowLeft, AlertCircle, CheckCircle2, Lock, LayoutGrid, RotateCcw } from 'lucide-react';
import { SLOT_LABELS, istTodayISO, isSlotLabelPast } from '@/lib/ist';
import { slotCapacityFor, turfCountOf, allocateBooking, existingFromSlotStats } from '@/lib/capacity';
import styles from './OfflineBookingClient.module.css';

const TIME_SLOTS = SLOT_LABELS;
const CLASS_CHOICES = { SOLO: [1, 2], TEAM: [3, 4, 5, 6], GROUP: [12] };
const STATUS_STYLES = {
  CONFIRMED: { bg: 'rgba(22,163,74,0.1)', color: '#16a34a', label: 'Confirmed' },
  PENDING: { bg: 'rgba(251,191,36,0.1)', color: '#d97706', label: 'Pending' },
  CANCELLED: { bg: 'rgba(239,68,68,0.1)', color: '#dc2626', label: 'Cancelled' },
};
const DEFAULT_PLAYERS = { SOLO: 1, TEAM: 6, GROUP: 12 };

const labelStyle = {
  display: 'block', fontSize: '13px', fontWeight: '700', marginBottom: '8px',
  color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.5px',
};
export default function OfflineBookingClient({ venues, offlineBookings = [] }) {
  const router = useRouter();
  const today = istTodayISO();
  const firstVenue = venues[0];

  const [form, setForm] = useState({
    venueId: firstVenue?.id || '',
    date: today,
    slots: [],
    sport: firstVenue?.sportTypes?.[0] || '',
    classification: 'SOLO',
    playersCount: 1,
    customerName: '',
    customerPhone: '',
  });
  const [slotStats, setSlotStats] = useState({});
  const [loading, setLoading] = useState(false);
  const [fetchingAvailability, setFetchingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [success, setSuccess] = useState(null);
  const [error, setError] = useState('');

  const selectedVenue = venues.find(v => v.id === form.venueId);
  const turfCount = turfCountOf(selectedVenue?.numberOfTurfs);
  const slotCapacity = slotCapacityFor(selectedVenue?.numberOfTurfs);

  const availabilityControllerRef = React.useRef(null);
  const submitControllerRef = React.useRef(null);

  useEffect(() => () => {
    if (availabilityControllerRef.current) availabilityControllerRef.current.abort();
    if (submitControllerRef.current) submitControllerRef.current.abort();
  }, []);

  const fetchAvailability = useCallback(async () => {
    if (!form.venueId || !form.date) return;
    if (availabilityControllerRef.current) availabilityControllerRef.current.abort();
    availabilityControllerRef.current = new AbortController();
    const signal = availabilityControllerRef.current.signal;
    setFetchingAvailability(true);
    setAvailabilityError('');
    try {
      const res = await apiFetch(`/api/venues/${form.venueId}/availability?date=${form.date}`, { signal });
      const data = await res.json();
      if (!res.ok) {
        setSlotStats({});
        setAvailabilityError(data.message || 'Could not load availability.');
        return;
      }
      setSlotStats(data.slotStats || {});
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.error('Failed to fetch availability', e);
      setSlotStats({});
      setAvailabilityError('Network error while checking availability.');
    } finally {
      setFetchingAvailability(false);
    }
  }, [form.venueId, form.date]);

  useEffect(() => { fetchAvailability(); }, [fetchAvailability]);

  const existingFor = (slotLabel) => existingFromSlotStats(slotStats[slotLabel]);

  const allocationFor = (slotLabel) => allocateBooking({
    existingBookings: existingFor(slotLabel),
    playersCount: form.playersCount,
    classification: form.classification,
    turfCount,
    blockedTurfs: new Set((slotStats[slotLabel]?.turfs || []).filter(t => t.blocked).map(t => t.turf)),
  });

  const slotState = (slotLabel) => {
    if (isSlotLabelPast(slotLabel, form.date)) return { disabled: true, note: 'PASSED' };
    const alloc = allocationFor(slotLabel);
    if (alloc.error) {
      return { disabled: true, note: alloc.error === 'group-needs-empty' ? 'NO FREE TURF' : 'FULL' };
    }
    return { disabled: false, turf: alloc.turf, used: slotStats[slotLabel]?.total || 0 };
  };

  const selectSlot = (slotLabel) => {
    setForm(prev => ({
      ...prev,
      slots: prev.slots.includes(slotLabel)
        ? prev.slots.filter(s => s !== slotLabel)
        : [...prev.slots, slotLabel].sort(),
    }));
    setError('');
  };

  const changeVenue = (venueId) => {
    const v = venues.find(x => x.id === venueId);
    setForm(prev => ({ ...prev, venueId, sport: v?.sportTypes?.[0] || '', slots: [] }));
    setError('');
  };

  const changeClassification = (classification) => {
    setForm(prev => ({ ...prev, classification, playersCount: DEFAULT_PLAYERS[classification], slots: [] }));
    setError('');
  };

  const setPlayers = (playersCount) => {
    setForm(prev => ({ ...prev, playersCount, slots: [] }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (availabilityError) { setError('Availability could not be verified. Please try again.'); return; }
    if (form.slots.length === 0) { setError('Please select at least one time slot.'); return; }
    if (!form.sport) { setError('Please select the sport being played.'); return; }
    if (!form.customerName.trim()) { setError('Please enter the walk-in customer name.'); return; }
    const unavailable = form.slots.find(s => slotState(s).disabled);
    if (unavailable) { setError(`${unavailable} is no longer available — pick another.`); return; }

    if (submitControllerRef.current) submitControllerRef.current.abort();
    submitControllerRef.current = new AbortController();
    const signal = submitControllerRef.current.signal;

    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          venueId: form.venueId,
          date: form.date,
          slots: form.slots,
          sport: form.sport,
          classification: form.classification,
          playersCount: form.playersCount,
          bookingType: 'OFFLINE',
          offlineCustomerName: form.customerName.trim(),
          offlineCustomerPhone: form.customerPhone.trim() || undefined,
        }),
        signal,
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess({
          name: form.customerName.trim(),
          slots: form.slots,
          count: data.slotsBooked || form.slots.length,
          turf: data.turf,
        });
        router.refresh();
      } else {
        setError(data.message || 'Failed to create the offline booking.');
        fetchAvailability();
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSuccess(null);
    setForm(p => ({ ...p, slots: [], customerName: '', customerPhone: '' }));
    setError('');
    fetchAvailability();
  };

  const selectedStates = form.slots.map(slotState);

  return (
    <div className={styles.page}>
      <header>
        <Link href="/vendor" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--muted)', fontSize: '13px', fontWeight: 600, textDecoration: 'none', marginBottom: '12px' }}>
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <h1 style={{ fontSize: '30px', fontWeight: 800, marginBottom: '6px', letterSpacing: '-0.5px' }}>Offline Booking</h1>
        <p style={{ color: 'var(--muted)', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          Book a walk-in player without a payment gateway.
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', background: 'rgba(22,163,74,0.1)', padding: '3px 10px', borderRadius: '100px' }}>₹0 Commission</span>
        </p>
      </header>

      {success ? (
        <section className="glass-morphism" style={{ padding: '64px 32px', textAlign: 'center' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '20px', background: 'rgba(22,163,74,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <CheckCircle2 size={32} color="#16a34a" />
          </div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '8px' }}>Walk-in Booked!</h2>
          <p style={{ color: 'var(--muted)', marginBottom: '12px' }}>
            {success.name} · {success.count} slot{success.count !== 1 ? 's' : ''}
            {success.turf ? ` · Turf ${success.turf}` : ''}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', marginBottom: '28px' }}>
            {success.slots.map(s => (
              <span key={s} style={{ fontSize: '12px', fontWeight: 700, color: 'var(--primary)', background: 'rgba(22,163,74,0.1)', padding: '6px 12px', borderRadius: '100px' }}>{s}</span>
            ))}
          </div>
          <button onClick={resetForm} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 22px', borderRadius: '12px', fontWeight: 700 }}>
            <RotateCcw size={17} /> Book another walk-in
          </button>
        </section>
      ) : (
        <section className="glass-morphism" style={{ padding: '32px' }}>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '26px' }}>
            <div className={styles.formGrid}>
              <div>
                <label style={labelStyle}>Select Venue</label>
                <select value={form.venueId} onChange={e => changeVenue(e.target.value)} className={styles.control} style={{ appearance: 'none', cursor: 'pointer' }}>
                  {venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Date</label>
                <input type="date" value={form.date} min={today} onChange={e => { setForm(prev => ({ ...prev, date: e.target.value, slots: [] })); setError(''); setAvailabilityError(''); }} className={styles.control} />
              </div>
            </div>

            <div className={styles.contactGrid}>
              <div>
                <label style={labelStyle}>Walk-in Customer Name *</label>
                <input value={form.customerName} onChange={e => { setForm(prev => ({ ...prev, customerName: e.target.value })); setError(''); }} placeholder="e.g. Rahul (walk-in)" className={styles.control} maxLength={60} />
              </div>
              <div>
                <label style={labelStyle}>Phone (optional)</label>
                <input value={form.customerPhone} onChange={e => setForm(prev => ({ ...prev, customerPhone: e.target.value }))} placeholder="e.g. 98765 43210" inputMode="tel" className={styles.control} maxLength={15} />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Sport Being Played</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {selectedVenue?.sportTypes?.map(s => {
                  const active = form.sport === s;
                  return (
                    <button key={s} type="button" onClick={() => { setForm(prev => ({ ...prev, sport: s })); setError(''); }} style={{
                      padding: '10px 18px', borderRadius: '12px', fontSize: '14px', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s', fontFamily: 'inherit',
                      background: active ? 'var(--primary)' : 'var(--secondary)', color: active ? 'white' : 'var(--foreground)',
                      border: active ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                    }}>{s}</button>
                  );
                })}
              </div>
            </div>

            <div>
              <label style={labelStyle}>Category &amp; Players</label>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                {['SOLO', 'TEAM', 'GROUP'].map(type => {
                  const active = form.classification === type;
                  return (
                    <button key={type} type="button" onClick={() => changeClassification(type)} style={{
                      flex: 1, padding: '11px 6px', borderRadius: '12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s', fontFamily: 'inherit',
                      background: active ? 'var(--primary)' : 'var(--secondary)', color: active ? 'white' : 'var(--foreground)',
                      border: active ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                    }}>{type[0] + type.slice(1).toLowerCase()}</button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {CLASS_CHOICES[form.classification].map(n => {
                  const active = form.playersCount === n;
                  return (
                    <button key={n} type="button" onClick={() => setPlayers(n)} style={{
                      minWidth: '58px', padding: '10px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', fontFamily: 'inherit',
                      background: active ? 'rgba(34,197,94,0.12)' : 'var(--secondary)', color: active ? 'var(--primary)' : 'var(--foreground)',
                      border: active ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                    }}>{n} {n === 1 ? 'player' : 'players'}</button>
                  );
                })}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '8px' }}>
                {form.classification === 'GROUP'
                  ? 'A group match needs a whole free turf (12 players).'
                  : `6v6 per turf · ${turfCount} turf${turfCount !== 1 ? 's' : ''} · up to ${slotCapacity} players per slot.`}
              </p>
            </div>

            <div>
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span style={{ ...labelStyle, marginBottom: 0 }}>Available Slots — select one or more</span>
                <span style={{ fontSize: '12px', color: form.slots.length ? 'var(--primary)' : 'var(--muted)', fontWeight: '700' }}>
                  {fetchingAvailability ? 'Checking availability…' : form.slots.length ? `${form.slots.length} selected` : 'None selected'}
                </span>
              </label>
              {availabilityError && (
                <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '12px', padding: '12px 16px', color: '#ef4444', fontSize: '13px', fontWeight: '600', marginBottom: '10px' }}>
                  <AlertCircle size={17} /> {availabilityError}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px', maxHeight: '230px', overflowY: 'auto', padding: '4px' }}>
                {TIME_SLOTS.map(s => {
                  const st = slotState(s);
                  const selected = form.slots.includes(s);
                  return (
                    <button key={s} type="button" disabled={st.disabled} aria-pressed={selected} onClick={() => selectSlot(s)} style={{
                      padding: '10px 8px', borderRadius: '10px', fontSize: '12px', fontWeight: '600', cursor: st.disabled ? 'not-allowed' : 'pointer', transition: 'all 0.2s', fontFamily: 'inherit', textAlign: 'center',
                      background: selected ? 'var(--primary)' : st.disabled ? 'rgba(239, 68, 68, 0.05)' : 'var(--secondary)',
                      color: selected ? 'white' : st.disabled ? '#ef4444' : 'var(--foreground)',
                      border: selected ? '1px solid var(--primary)' : st.disabled ? '1px solid rgba(239, 68, 68, 0.2)' : '1px solid var(--glass-border)',
                      opacity: st.disabled ? 0.6 : 1,
                    }}>
                      {s.replace(' – ', ' > ')}
                      <div style={{ fontSize: '10px', marginTop: '3px', fontWeight: '700', opacity: 0.9 }}>
                        {st.disabled ? st.note : `${st.used}/${slotCapacity}`}
                      </div>
                      {!st.disabled && <div style={{ fontSize: '9px', marginTop: '1px', opacity: 0.75 }}>Turf {st.turf}</div>}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.slots.length > 0 && (
              <div style={{ background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '14px' }}>
                    <LayoutGrid size={16} color="var(--primary)" /> Selected slots
                  </span>
                  <span style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: '600' }}>
                    {form.slots.length} booking{form.slots.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {form.slots.map((s, i) => {
                    const state = selectedStates[i];
                    const stat = slotStats[s];
                    return (
                      <div key={s} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
                        <span style={{ fontSize: '13px', fontWeight: '700' }}>{s.replace(' – ', ' > ')}</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--muted)', fontWeight: '600' }}>
                          {stat?.total || 0}/{slotCapacity} players
                          {!state?.disabled && <span style={{ color: 'var(--primary)' }}>Turf {state?.turf}</span>}
                          <button type="button" onClick={() => selectSlot(s)} aria-label={`Remove ${s}`} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '13px', fontWeight: '700' }}>Remove</button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {error && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '12px', padding: '14px 18px', color: '#ef4444', fontSize: '14px', fontWeight: '500' }}>
                <AlertCircle size={18} /> {error}
              </div>
            )}

            <button type="submit" disabled={loading || fetchingAvailability || Boolean(availabilityError)} className="btn-primary" style={{
              padding: '18px', borderRadius: '16px', fontSize: '16px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
              boxShadow: '0 10px 20px rgba(34, 197, 94, 0.2)', opacity: loading || fetchingAvailability || availabilityError ? 0.7 : 1, cursor: loading || fetchingAvailability || availabilityError ? 'not-allowed' : 'pointer',
            }}>
              {loading ? 'Booking…' : <><Lock size={20} /> Confirm Offline Booking</>}
            </button>
          </form>
        </section>
      )}

      <section className={styles.history}>
        <div className={styles.historyHeader}>
          <h2>Recent offline bookings</h2>
          <span>{offlineBookings.length} shown</span>
        </div>
        {offlineBookings.length === 0 ? (
          <div className={styles.empty}>No offline bookings yet. Walk-in bookings you create will appear here.</div>
        ) : (
          <div className={styles.historyList}>
            {offlineBookings.map(b => {
              const status = STATUS_STYLES[b.status] || STATUS_STYLES.PENDING;
              return (
                <Link key={b.id} href={`/vendor/bookings/${b.id}`} className={styles.historyRow}>
                  <span className={styles.customer}>
                    <span className={styles.avatar}>{b.userInitials}</span>
                    <span className={styles.customerText}>
                      <strong>{b.userName}</strong>
                      <small>{b.venueName}</small>
                      <small className={styles.mobileMeta}>{b.dateStr} · {b.slot}</small>
                    </span>
                  </span>
                  <span className={styles.historyCell}>
                    {b.dateStr}
                    <small>{b.slot}</small>
                  </span>
                  <span className={styles.historyCell}>
                    {b.classification}
                    <small>{b.playersCount} {b.playersCount === 1 ? 'player' : 'players'}</small>
                  </span>
                  <span className={styles.status} style={{ background: status.bg, color: status.color }}>{status.label}</span>
                  <span className={styles.details}>Details →</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
