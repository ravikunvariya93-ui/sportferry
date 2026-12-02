'use client';

import React, { useMemo, useState } from 'react';
import { apiFetch } from '@/lib/clientApi';
import { formatINR } from '@/lib/format';
import { ShieldCheck, AlertTriangle, ArrowDownCircle, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const STATUS_STYLES = {
  CONFIRMED: { bg: 'rgba(22,163,74,0.1)', color: '#16a34a', label: 'Confirmed' },
  PENDING:   { bg: 'rgba(251,191,36,0.1)', color: '#d97706', label: 'Pending' },
  CANCELLED: { bg: 'rgba(239,68,68,0.1)',  color: '#dc2626', label: 'Cancelled' },
  PAYMENT_PENDING: { bg: 'rgba(59,130,246,0.1)', color: '#3b82f6', label: 'Payment Pending' },
};

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export function filterVendorBookings(rows, f) {
  const query = (f.search || '').trim().toLowerCase();
  return (rows || []).filter(b => {
    if (f.status && f.status !== 'ALL' && b.status !== f.status) return false;
    if (f.venueId && b.venueId !== f.venueId) return false;
    if (f.bookingType && b.bookingType !== f.bookingType) return false;
    if (f.classification && b.classification !== f.classification) return false;
    // dateISO is the IST calendar day, so filtering matches what players see.
    if (f.dateFrom && (!b.dateISO || b.dateISO < f.dateFrom)) return false;
    if (f.dateTo && (!b.dateISO || b.dateISO > f.dateTo)) return false;
    if (query) {
      const haystack = [b.userName, b.venueName, b.dateStr, b.slot, b.classification, b.status]
        .filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

const EMPTY_FILTERS = { status: 'ALL', venueId: '', bookingType: '', classification: '', dateFrom: '', dateTo: '', search: '' };

const controlStyle = {
  width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--glass-border)',
  background: 'var(--secondary)', color: 'var(--foreground)', fontFamily: 'inherit', fontSize: '13px', outline: 'none',
};
const filterLabelStyle = { display: 'block', fontSize: '11px', fontWeight: '700', color: 'var(--muted)', marginBottom: '5px', textTransform: 'uppercase', letterSpacing: '0.4px' };

export default function VendorBookingsTable({ bookings, title = 'All Bookings' }) {
  const router = useRouter();
  const [localBookings, setLocalBookings] = useState(bookings);
  const [loadingId, setLoadingId] = useState(null);
  const [errorId, setErrorId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const actionControllerRef = React.useRef(null);

  React.useEffect(() => {
    setLocalBookings(bookings);
  }, [bookings]);

  React.useEffect(() => {
    return () => {
      if (actionControllerRef.current) actionControllerRef.current.abort();
    };
  }, []);

  const venues = useMemo(() => {
    const map = new Map();
    for (const b of bookings || []) {
      if (b.venueId) map.set(b.venueId, b.venueName || 'Unknown Venue');
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [bookings]);

  const statusCounts = useMemo(() => {
    const counts = { ALL: (bookings || []).length };
    for (const b of bookings || []) counts[b.status] = (counts[b.status] || 0) + 1;
    return counts;
  }, [bookings]);

  const filteredBookings = useMemo(() => filterVendorBookings(localBookings, filters), [localBookings, filters]);
  const hasFilters = Boolean(filters.status !== 'ALL' || filters.venueId || filters.bookingType || filters.classification || filters.dateFrom || filters.dateTo || filters.search);
  const updateFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));

  const handleApprove = async (bookingId) => {
    if (actionControllerRef.current) actionControllerRef.current.abort();
    actionControllerRef.current = new AbortController();
    const signal = actionControllerRef.current.signal;

    setLoadingId(bookingId);
    setErrorId(null);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CONFIRMED' }),
        signal,
      });
      if (res.ok) {
        setLocalBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: 'CONFIRMED' } : b));
        router.refresh();
      } else {
        setErrorId(bookingId);
        const d = await res.json();
        setErrorMsg(d.message || 'Failed to approve.');
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      setErrorId(bookingId);
      setErrorMsg('Network error.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <section className="glass-morphism" style={{ padding: '24px' }}>
      <h2 style={{ fontSize: '18px', fontWeight: '700', marginBottom: '16px' }}>{title} ({filteredBookings.length})</h2>

      <div role="group" aria-label="Filter by status" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
        {STATUS_TABS.map(t => {
          const active = filters.status === t.key;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={active}
              onClick={() => updateFilter('status', t.key)}
              style={{
                padding: '8px 14px', borderRadius: '100px', fontFamily: 'inherit', fontSize: '12px', fontWeight: '700', cursor: 'pointer',
                background: active ? 'var(--primary)' : 'var(--secondary)',
                color: active ? '#fff' : 'var(--foreground)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
              }}
            >
              {t.label} ({statusCounts[t.key] || 0})
            </button>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-search">Search</label>
          <div style={{ position: 'relative' }}>
            <Search size={14} aria-hidden="true" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input
              id="vendor-booking-search"
              type="search"
              value={filters.search}
              onChange={e => updateFilter('search', e.target.value)}
              placeholder="Customer, venue, slot…"
              style={{ ...controlStyle, paddingLeft: '32px' }}
            />
          </div>
        </div>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-venue">Venue</label>
          <select id="vendor-booking-venue" value={filters.venueId} onChange={e => updateFilter('venueId', e.target.value)} style={controlStyle}>
            <option value="">All venues</option>
            {venues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-date-from">From date</label>
          <input id="vendor-booking-date-from" type="date" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={e => updateFilter('dateFrom', e.target.value)} style={controlStyle} />
        </div>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-date-to">To date</label>
          <input id="vendor-booking-date-to" type="date" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={e => updateFilter('dateTo', e.target.value)} style={controlStyle} />
        </div>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-type">Booking type</label>
          <select id="vendor-booking-type" value={filters.bookingType} onChange={e => updateFilter('bookingType', e.target.value)} style={controlStyle}>
            <option value="">All types</option>
            <option value="ONLINE">Online</option>
            <option value="OFFLINE">Offline</option>
          </select>
        </div>
        <div>
          <label style={filterLabelStyle} htmlFor="vendor-booking-class">Category</label>
          <select id="vendor-booking-class" value={filters.classification} onChange={e => updateFilter('classification', e.target.value)} style={controlStyle}>
            <option value="">All categories</option>
            <option value="SOLO">Solo</option>
            <option value="TEAM">Team</option>
            <option value="GROUP">Group</option>
          </select>
        </div>
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={() => setFilters(EMPTY_FILTERS)}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 12px', marginBottom: '16px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--secondary)', color: 'var(--foreground)', fontFamily: 'inherit', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
        >
          <X size={13} aria-hidden="true" /> Clear filters
        </button>
      )}

      {filteredBookings.length === 0 ? (
        <div style={{ color: 'var(--muted)', padding: '24px', textAlign: 'center', background: 'var(--secondary)', borderRadius: '12px' }}>
          {hasFilters || filters.status !== 'ALL' ? 'No bookings match these filters.' : 'No bookings have been made on your venues yet.'}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--glass-border)' }}>
                {['Customer', 'Venue', 'Date', 'Slot', 'Amount', 'Type', 'Status', 'Action'].map(h => (
                  <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '600', color: 'var(--muted)', fontSize: '12px', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map(b => {
                const statusStyle = STATUS_STYLES[b.status] || STATUS_STYLES.PENDING;
                const isLoading = loadingId === b.id;
                const hasError = errorId === b.id;
                const isCancelled = b.status === 'CANCELLED';
                return (
                  <tr key={b.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: '600', flexShrink: 0 }}>
                          {b.userInitials}
                        </div>
                        <Link href={`/vendor/bookings/${b.id}`} style={{ fontWeight: '600', color: 'var(--primary)', textDecoration: 'none' }}>
                          {b.userName}
                        </Link>
                        <Link href={`/vendor/bookings/${b.id}`} style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--muted)', textDecoration: 'none', whiteSpace: 'nowrap' }}>Details →</Link>
                      </div>
                    </td>
                    <td style={{ padding: '12px', color: 'var(--muted)' }}>
                      {b.venueId ? (
                        <Link href={`/venue/${b.venueId}`} style={{ color: 'inherit', textDecoration: 'none' }}>{b.venueName}</Link>
                      ) : (
                        b.venueName
                      )}
                    </td>
                    <td style={{ padding: '12px', whiteSpace: 'nowrap', color: 'var(--muted)' }}>{b.dateStr}</td>
                    <td style={{ padding: '12px', whiteSpace: 'nowrap', color: 'var(--muted)', fontSize: '13px' }}>{b.slot}</td>
                    <td style={{ padding: '12px', fontWeight: '600' }}>{formatINR(b.amount)}</td>
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span style={{ fontSize: '11px', fontWeight: '700', padding: '4px 8px', borderRadius: '6px', background: 'var(--secondary)', color: 'var(--foreground)', border: '1px solid var(--glass-border)', textTransform: 'uppercase' }}>
                          {b.classification}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: '600' }}>({b.playersCount}p)</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ padding: '4px 10px', borderRadius: '100px', fontSize: '12px', fontWeight: '600', background: statusStyle.bg, color: statusStyle.color }}>
                            {statusStyle.label}
                          </span>
                          {b.bookingType === 'OFFLINE' && (
                            <span style={{ fontSize: '10px', color: 'var(--muted)', background: 'var(--secondary)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--glass-border)' }}>OFFLINE</span>
                          )}
                        </div>
                        {isCancelled && b.cancelledBy && (
                          <div style={{ fontSize: '11px', color: 'var(--muted)', lineHeight: '1.5' }}>
                            <span style={{ color: '#dc2626', fontWeight: '600' }}>
                              By {b.cancelledBy === 'PLAYER' ? 'Player' : b.cancelledBy === 'ADMIN' ? 'Admin' : 'System'}
                            </span>
                            {b.cancellationReason && (
                              <span> — {b.cancellationReason.length > 40 ? b.cancellationReason.substring(0, 40) + '…' : b.cancellationReason}</span>
                            )}
                            {b.refundAmount > 0 && (
                              <div style={{ color: '#16a34a', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                                <ArrowDownCircle size={11} /> {formatINR(b.refundAmount)} refund ({b.refundPercent}%)
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {b.status === 'PENDING' && (
                          <button
                            onClick={() => handleApprove(b.id)}
                            disabled={isLoading}
                            style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: '600' }}
                          >
                            {isLoading ? '...' : <><ShieldCheck size={14} /> Approve</>}
                          </button>
                        )}
                      </div>
                      {hasError && errorId === b.id && (
                        <div style={{ fontSize: '11px', color: '#dc2626', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <AlertTriangle size={12} /> {errorMsg}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
