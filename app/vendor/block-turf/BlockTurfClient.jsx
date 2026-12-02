'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/clientApi';
import { ArrowLeft, AlertCircle, Ban, CheckCircle2, Trash2 } from 'lucide-react';
import { SLOT_LABELS, formatSlotLabel, istTodayISO, isSlotLabelPast } from '@/lib/ist';

const REASONS = [
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'PRIVATE', label: 'Private Use' },
  { value: 'TOURNAMENT', label: 'Tournament' },
];

const labelStyle = { display: 'block', fontSize: '13px', fontWeight: 700, marginBottom: '8px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.5px' };
const fieldStyle = { width: '100%', padding: '13px', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: '12px', color: 'var(--foreground)', fontFamily: 'inherit', fontSize: '14px' };

export default function BlockTurfClient({ venues }) {
  const today = istTodayISO();
  const [venueId, setVenueId] = useState(venues[0]?.id || '');
  const [form, setForm] = useState({
    date: today,
    turf: venues[0]?.turfs?.[0]?.order || 1,
    slot: '',
    reason: 'MAINTENANCE',
    note: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [blocks, setBlocks] = useState([]);

  const venue = venues.find(v => v.id === venueId);
  const turfs = venue?.turfs || [];
  const availableSlots = SLOT_LABELS.filter(s => form.date > today || !isSlotLabelPast(s, form.date));

  const loadBlocks = useCallback(async () => {
    if (!venueId || !form.date) return;
    const res = await apiFetch(`/api/vendor/blocks?venueId=${venueId}&date=${form.date}`);
    if (res.ok) setBlocks((await res.json()).blocks || []);
    else setBlocks([]);
  }, [venueId, form.date]);

  useEffect(() => { loadBlocks(); }, [loadBlocks]);

  const releaseBlock = async (id) => {
    if (!window.confirm('Release this blocked slot?')) return;
    const res = await apiFetch(`/api/vendor/blocks?id=${id}`, { method: 'DELETE' });
    if (res.ok) loadBlocks();
    else setError('Could not release that block.');
  };

  const changeVenue = (id) => {
    const next = venues.find(v => v.id === id);
    setVenueId(id);
    setForm(p => ({ ...p, turf: next?.turfs?.[0]?.order || 1, slot: '' }));
    setBlocked(false);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.slot) { setError('Pick a slot to block.'); return; }
    setLoading(true);
    setError('');
    setBlocked(false);
    try {
      const res = await apiFetch('/api/vendor/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ venueId, turf: Number(form.turf), date: form.date, slot: form.slot, reason: form.reason, note: form.note }),
      });
      const data = await res.json();
      if (res.ok) {
        setBlocked(true);
        setForm(p => ({ ...p, slot: '', note: '' }));
        loadBlocks();
      } else {
        setError(data.message || 'Could not block the turf slot.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '720px' }}>
      <header>
        <Link href="/vendor" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--muted)', fontSize: '13px', fontWeight: 600, textDecoration: 'none', marginBottom: '12px' }}>
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <h1 style={{ fontSize: '30px', fontWeight: 800, marginBottom: '6px', letterSpacing: '-0.5px' }}>Block Turf</h1>
        <p style={{ color: 'var(--muted)', fontSize: '15px' }}>Reserve a turf slot for maintenance, private use or a tournament.</p>
      </header>

      {blocked && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.25)', borderRadius: '12px', padding: '14px 18px', color: 'var(--primary)', fontSize: '13px', fontWeight: 600 }}>
          <CheckCircle2 size={17} /> Turf slot blocked successfully. Pick another slot to block more.
        </div>
      )}

      <section className="glass-morphism" style={{ padding: '26px' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label style={labelStyle}>Venue</label>
            <select value={venueId} onChange={e => changeVenue(e.target.value)} style={{ ...fieldStyle, cursor: 'pointer' }}>
              {venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <label style={labelStyle}>Date</label>
              <input type="date" value={form.date} min={today} onChange={e => setForm(p => ({ ...p, date: e.target.value, slot: '' }))} style={fieldStyle} />
            </div>
            <div>
              <label style={labelStyle}>Turf</label>
              <select value={form.turf} onChange={e => setForm(p => ({ ...p, turf: Number(e.target.value) }))} style={{ ...fieldStyle, cursor: 'pointer' }}>
                {turfs.map(t => <option key={t.order} value={t.order}>{t.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Time Slot</label>
            <select value={form.slot} onChange={e => setForm(p => ({ ...p, slot: e.target.value }))} style={{ ...fieldStyle, cursor: 'pointer' }}>
              <option value="">Select a slot…</option>
              {availableSlots.map(s => <option key={s} value={s}>{s.replace(' \u2013 ', ' – ')}</option>)}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Reason</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {REASONS.map(r => {
                const active = form.reason === r.value;
                return (
                  <button key={r.value} type="button" onClick={() => setForm(p => ({ ...p, reason: r.value }))} style={{
                    padding: '10px 16px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                    background: active ? 'var(--primary)' : 'var(--secondary)', color: active ? 'white' : 'var(--foreground)',
                    border: active ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                  }}>{r.label}</button>
                );
              })}
            </div>
          </div>

          <div>
            <label style={labelStyle}>Note (optional)</label>
            <input value={form.note} onChange={e => setForm(p => ({ ...p, note: e.target.value }))} maxLength={200} placeholder="e.g. Floodlight repair" style={fieldStyle} />
          </div>

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '12px', padding: '12px 16px', color: '#dc2626', fontSize: '13px' }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <button type="submit" disabled={loading || !venue} className="btn-primary" style={{ padding: '15px', borderRadius: '14px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', opacity: loading ? 0.7 : 1 }}>
            <Ban size={18} /> {loading ? 'Blocking…' : 'Block Turf'}
          </button>
        </form>
      </section>

      <section className="glass-morphism" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '14px' }}>Blocked slots on {form.date}</h2>
        {blocks.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: '13px' }}>No turfs are blocked on this date.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {blocks.map(b => (
              <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', borderRadius: '10px', background: 'var(--secondary)', border: '1px solid var(--glass-border)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '180px' }}>
                  <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Turf {b.turf} · {formatSlotLabel(b.startTime, b.endTime)}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                    {REASONS.find(r => r.value === b.reason)?.label || b.reason}{b.note ? ` · ${b.note}` : ''}
                  </div>
                </div>
                <button type="button" onClick={() => releaseBlock(b.id)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '9px', border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  <Trash2 size={13} /> Release
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
