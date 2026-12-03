import mongoose from 'mongoose';

/**
 * Independent record of money-affecting admin actions (refunds, settlements,
 * batch status changes, withdrawal decisions) and account/venue changes.
 *
 * Written by `lib/auditLog.js` from the API handlers — never by the client —
 * so a failed write cannot be hidden by the UI. Append-only by convention.
 */
const AuditLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  actorName: { type: String, default: '' },
  // Stable machine name, e.g. 'refund.execute', 'payout.settle'.
  action: { type: String, required: true, index: true },
  // What the action touched.
  entity: { type: String, default: '' }, // 'Booking' | 'PayoutBatch' | 'Withdrawal' | 'User' | 'Venue'
  entityId: { type: String, default: '' },
  // Small, flat summary — amounts, statuses, counts. Never store secrets or
  // full request bodies.
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, collection: 'auditlogs' });

// Keep one year of audit history; older rows age out automatically so the
// append-only log cannot grow without bound.
AuditLogSchema.index({ createdAt: -1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export default (mongoose.models && mongoose.models.AuditLog) || mongoose.model('AuditLog', AuditLogSchema);
