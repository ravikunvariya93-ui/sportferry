import AuditLog from '@/models/AuditLog';

/**
 * Record an admin action. Fire-and-forget by design: auditing must never break
 * the action it records, so a write failure is logged and swallowed. Callers
 * pass the session they already have; only the action/entity/meta are new.
 *
 * @param {object} session The admin's session (`session.user.id` / `.name`).
 * @param {object} entry
 * @param {string} entry.action Machine name, e.g. 'refund.execute'.
 * @param {string} [entry.entity] 'Booking' | 'PayoutBatch' | 'Withdrawal' | 'User' | 'Venue'
 * @param {string} [entry.entityId]
 * @param {object} [entry.meta] Flat summary (amounts, statuses, counts).
 */
export async function recordAudit(session, { action, entity = '', entityId = '', meta = {} }) {
  try {
    await AuditLog.create({
      actor: session.user.id,
      actorName: session.user.name || '',
      action,
      entity,
      entityId: String(entityId || ''),
      meta,
    });
  } catch (error) {
    console.error('[auditLog] failed to record', action, error?.message);
  }
}
