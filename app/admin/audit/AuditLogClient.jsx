'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/clientApi';
import { formatINR } from '@/lib/format';
import { formatDateTimeIST } from '@/lib/ist';
import { ScrollText, RefreshCw } from 'lucide-react';
import styles from '../admin.module.css';
import StateBlock from '@/components/ui/StateBlock';

const ACTIONS = [
  { key: '', label: 'All actions' },
  { key: 'refund.execute', label: 'Refunds' },
  { key: 'payout.settle', label: 'Settlements' },
  { key: 'payout.status', label: 'Payout status' },
  { key: 'withdrawal.status', label: 'Withdrawals' },
  { key: 'user.role', label: 'Role changes' },
  { key: 'user.block', label: 'Blocks' },
  { key: 'user.delete', label: 'User deletions' },
  { key: 'venue.delete', label: 'Venue deletions' },
];

const ACTION_STYLES = {
  'refund.execute': styles.badgePending,
  'payout.settle': styles.badgeConfirmed,
  'payout.status': styles.badgePending,
  'withdrawal.status': styles.badgePending,
  'user.role': styles.badgePending,
  'user.block': styles.badgeCancelled,
  'user.delete': styles.badgeCancelled,
  'venue.delete': styles.badgeCancelled,
};

/** Render the small flat meta object as "key: value" chips. */
function metaChips(meta = {}) {
  return Object.entries(meta)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      const value = ['amount'].includes(k) && Number.isFinite(Number(v)) ? formatINR(v) : String(v);
      return `${k}: ${value}`;
    });
}

export default function AuditLogClient() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (action) params.set('action', action);
      const res = await apiFetch(`/api/admin/audit?${params}`, { signal });
      if (res.ok) {
        const d = await res.json();
        setEntries(d.entries || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
      }
    } catch (e) {
      if (e.name !== 'AbortError') console.error(e);
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <div>
      <div className={styles.pageHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ScrollText size={28} color="#8b5cf6" />
          <div>
            <h1 className={styles.pageTitle}>Audit Log</h1>
            <p className={styles.pageSubtitle}>{total} recorded action{total !== 1 ? 's' : ''} — refunds, settlements, withdrawals, roles and deletions.</p>
          </div>
        </div>
      </div>

      <div className={styles.filterBar} style={{ marginBottom: '20px' }}>
        <select
          className={styles.filterSelect}
          value={action}
          onChange={e => { setAction(e.target.value); setPage(1); }}
        >
          {ACTIONS.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
        <button className={styles.pageBtn} onClick={() => load()} title="Refresh" style={{ padding: '10px 12px' }}>
          <RefreshCw size={15} />
        </button>
      </div>

      <div className={styles.sectionCard}>
        {loading ? (
          <StateBlock loading label="Loading audit log…" />
        ) : entries.length === 0 ? (
          <StateBlock icon="🧾" label="No matching actions recorded" />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr>
              </thead>
              <tbody>
                {entries.map(e => (
                  <tr key={e.id}>
                    <td style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>{formatDateTimeIST(e.createdAt)}</td>
                    <td style={{ fontWeight: 600 }}>{e.actorName}</td>
                    <td>
                      <span className={`${styles.badge} ${ACTION_STYLES[e.action] || ''}`}>{e.action}</span>
                    </td>
                    <td style={{ fontSize: '12px' }}>
                      {e.entity || '—'}
                      {e.entityId ? <div style={{ fontSize: '11px', color: '#64748b' }}>{e.entityId.slice(-8)}</div> : null}
                    </td>
                    <td style={{ fontSize: '12px', color: '#64748b' }}>
                      {metaChips(e.meta).join(' · ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
          <button className={styles.pageBtn} disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button>
          <span style={{ alignSelf: 'center', fontSize: '12px', color: '#64748b' }}>Page {page} of {totalPages}</span>
          <button className={styles.pageBtn} disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
        </div>
      )}
    </div>
  );
}
