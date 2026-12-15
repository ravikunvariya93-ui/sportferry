'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiFetch } from '@/lib/clientApi';
import { formatINR, initialsOf } from '@/lib/format';
import { adminBadgeClass } from '@/lib/statusStyles';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CalendarCheck, RefreshCw, Search, Download, AlertCircle, CheckCircle2,
  RotateCcw, Clock3,
} from 'lucide-react';
import adminStyles from '../admin.module.css';
import styles from './bookings.module.css';

const PAGE_SIZE = 25;

const TABS = [
  { key: 'ALL', label: 'All Bookings', hint: 'Every booking in this view' },
  { key: 'UPCOMING', label: 'Upcoming', hint: 'Slots starting after now' },
  { key: 'ACTIVE', label: 'Active / In-Progress', hint: 'Slot running right now' },
  { key: 'COMPLETED', label: 'Completed', hint: 'Slots already finished' },
  { key: 'CANCELLED', label: 'Cancelled', hint: 'Cancelled bookings' },
];

function refundInfo(b) {
  if (b.status !== 'CANCELLED' || !b.cancelledBy) return null;
  if (!(b.refundAmount > 0)) return { text: 'No refund due', Icon: CheckCircle2, tone: 'muted' };
  if (b.refundStatus === 'COMPLETED') return { text: `${formatINR(b.refundAmount)} refunded`, Icon: CheckCircle2, tone: 'success' };
  if (b.refundStatus === 'FAILED') return { text: `${formatINR(b.refundAmount)} refund failed`, Icon: AlertCircle, tone: 'danger' };
  return { text: `${formatINR(b.refundAmount)} refund pending`, Icon: Clock3, tone: 'warn' };
}

export default function BookingsClient() {
  const searchParams = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const statusParam = searchParams.get('status') || '';
  const [tab, setTab] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [venueFilter, setVenueFilter] = useState(searchParams.get('venueId') || '');
  const [cityFilter, setCityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [venues, setVenues] = useState([]);
  const [cities, setCities] = useState([]);

  useEffect(() => {
    apiFetch('/api/admin/venues?limit=200').then(r => r.json()).then(d => {
      const v = d.venues || [];
      setVenues(v);
      setCities([...new Set(v.map(x => x.city).filter(Boolean))].sort());
    }).catch(() => {});
  }, []);

  const fetchBookings = useCallback(async (signal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: PAGE_SIZE });
      if (tab !== 'ALL') params.set('tab', tab);
      if (statusParam) params.set('status', statusParam);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (venueFilter) params.set('venueId', venueFilter);
      if (cityFilter) params.set('city', cityFilter);
      if (typeFilter) params.set('bookingType', typeFilter);
      if (classFilter) params.set('classification', classFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await apiFetch(`/api/admin/bookings?${params}`, { signal });
      const data = await res.json();
      setBookings(data.bookings || []);
      setCounts(data.counts || {});
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, tab, statusParam, dateFrom, dateTo, venueFilter, cityFilter, typeFilter, classFilter, searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    fetchBookings(controller.signal);
    return () => controller.abort();
  }, [fetchBookings]);

  const clearFilters = () => {
    setDateFrom('');
    setDateTo('');
    setVenueFilter('');
    setCityFilter('');
    setTypeFilter('');
    setClassFilter('');
    setSearchQuery('');
    setPage(1);
  };

  const exportCsv = () => {
    const header = 'Booking ID,Type,Customer,Venue,Date,Slot,Turf,Sport,Team,Player names,Amount,Status\n';
    const body = bookings.map(b => [b.ref, b.bookingType, b.userName, b.venueName, b.dateStr, b.slot, `T${b.turf}`, b.sport, `${b.playersCount} ${b.classification}`, (b.playerNames || []).filter(Boolean).join(', '), b.amount, b.status].map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bookings.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasFilters = Boolean(dateFrom || dateTo || venueFilter || cityFilter || typeFilter || classFilter || searchQuery.trim());
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div>
          <div className={styles.context}>Operations ledger</div>
          <h1 className={styles.title}>Bookings</h1>
          <p className={styles.subtitle}>{total} bookings in this view</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.actionBtn} onClick={() => fetchBookings()} title="Refresh bookings">
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" className={`${styles.actionBtn} ${styles.actionPrimary}`} onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </header>

      <nav className={styles.statusRail} aria-label="Booking status">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`${styles.statusTab} ${tab === t.key ? styles.statusTabActive : ''}`}
            onClick={() => { setTab(t.key); setPage(1); }}
            aria-pressed={tab === t.key}
            title={t.hint}
          >
            <span>{t.label}</span>
            <span className={styles.tabCount}>{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </nav>

      <section className={styles.filterDeck} aria-label="Booking filters">
        <div className={styles.filterTop}>
          <label className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="Search customer name, email or phone"
              aria-label="Search customer name, email or phone"
            />
          </label>
          {hasFilters && (
            <button type="button" className={styles.clearBtn} onClick={clearFilters}>
              <RotateCcw size={13} /> Clear filters
            </button>
          )}
        </div>

        <div className={styles.filterGrid}>
          <label className={styles.field}>
            <span>From date</span>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} />
          </label>
          <label className={styles.field}>
            <span>To date</span>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} />
          </label>
          <label className={styles.field}>
            <span>Venue</span>
            <select value={venueFilter} onChange={(e) => { setVenueFilter(e.target.value); setPage(1); }}>
              <option value="">All venues</option>
              {venues.map(v => <option key={v.id || v._id} value={v.id || v._id}>{v.name}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>City</span>
            <select value={cityFilter} onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}>
              <option value="">All cities</option>
              {cities.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>Booking type</span>
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
              <option value="">All types</option>
              <option value="ONLINE">Online</option>
              <option value="OFFLINE">Offline</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Class</span>
            <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1); }}>
              <option value="">All classes</option>
              <option value="SOLO">Solo</option>
              <option value="TEAM">Team</option>
              <option value="GROUP">Group</option>
            </select>
          </label>
        </div>
      </section>

      <section className={styles.ledger} aria-label="Booking ledger">
        <div className={styles.ledgerHead}>
          <div>
            <h2 className={styles.ledgerTitle}>Booking ledger</h2>
            <p className={styles.ledgerMeta}>Newest bookings first</p>
          </div>
          <div className={styles.range}>
            Showing {rangeStart}–{rangeEnd} of {total}
          </div>
        </div>

        {loading ? (
          <div className={styles.state}>
            <div className={styles.stateIcon}><RefreshCw size={20} /></div>
            <div className={styles.stateTitle}>Loading bookings</div>
            <p className={styles.stateText}>Reading the latest ledger entries…</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className={styles.state}>
            <div className={styles.stateIcon}><CalendarCheck size={22} /></div>
            <div className={styles.stateTitle}>Nothing in this view</div>
            <p className={styles.stateText}>Change a filter or switch status to find other bookings.</p>
            {hasFilters && <button type="button" className={styles.stateAction} onClick={clearFilters}>Clear filters</button>}
          </div>
        ) : (
          <>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Booking ID</th>
                    <th scope="col">Type</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Venue &amp; slot</th>
                    <th scope="col">Players</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Status</th>
                    <th scope="col">Refund</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => {
                    const isCancelled = b.status === 'CANCELLED';
                    const refund = refundInfo(b);
                    return (
                      <tr key={b.id} className={isCancelled ? styles.cancelledRow : undefined}>
                        <td data-label="Booking ID" className={styles.refCell}>{b.ref}</td>
                        <td data-label="Type">
                          <span className={`${adminStyles.badge} ${b.bookingType === 'OFFLINE' ? styles.typeOffline : styles.typeOnline}`}>
                            {b.bookingType === 'OFFLINE' ? 'Offline' : 'Online'}
                          </span>
                        </td>
                        <td data-label="Customer">
                          <div className={styles.customer}>
                            <div className={adminStyles.userAvatar}>{initialsOf(b.userName, '?')}</div>
                            <div className={styles.customerDetail}>
                              {b.userId ? (
                                <Link href={`/admin/users/${b.userId}`} className={styles.customerLink}>{b.userName}</Link>
                              ) : <span className={styles.customerLink}>{b.userName}</span>}
                              {b.userEmail && <span className={styles.secondary}>{b.userEmail}</span>}
                            </div>
                          </div>
                        </td>
                        <td data-label="Venue & slot">
                          <div className={styles.primary}>{b.venueName}</div>
                          <div className={styles.secondary}>{b.dateStr}, {b.slot}</div>
                          <div className={styles.secondary}>{b.venueCity ? `${b.venueCity}, ` : ''}T{b.turf} ({b.sport || 'Sport'})</div>
                        </td>
                        <td data-label="Players" className={styles.playersCell}>
                          {b.playersCount} <span className={styles.secondary}>{b.classification}</span>
                          {(b.playerNames || []).some(Boolean) && (
                            <div className={styles.secondary} title={(b.playerNames || []).filter(Boolean).join(', ')}>
                              {(b.playerNames || []).filter(Boolean).join(', ')}
                            </div>
                          )}
                        </td>
                        <td data-label="Amount" className={styles.amount}>{formatINR(b.amount)}</td>
                        <td data-label="Status">
                          <span className={`${adminStyles.badge} ${adminBadgeClass(b.status, adminStyles)}`}>{b.status}</span>
                        </td>
                        <td data-label="Refund" className={styles.refundCell}>
                          {refund ? (
                            <>
                              <div className={styles.secondary}>By {b.cancelledBy}</div>
                              <div className={`${styles.refundText} ${refund.tone ? styles[`refund_${refund.tone}`] : ''}`}>
                                <refund.Icon size={12} aria-hidden="true" /> {refund.text}
                              </div>
                            </>
                          ) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={styles.pager}>
              <button type="button" className={styles.pagerBtn} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
              <span className={styles.pageInfo}>Page {page} of {totalPages}</span>
              <button type="button" className={styles.pagerBtn} disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
