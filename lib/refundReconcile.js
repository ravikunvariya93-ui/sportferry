/** Build the Mongo update for a Razorpay refund webhook event. No DB, no network. */
export function refundUpdateForEvent(event) {
  if (!['refund.created', 'refund.processed', 'refund.failed'].includes(event?.event)) return null;

  const refund = event.payload?.refund?.entity;
  const paymentId = refund?.payment_id;
  const refundId = refund?.id;
  if (!paymentId && !refundId) return null;

  const or = [];
  if (paymentId) or.push({ paymentId });
  if (refundId) or.push({ refundId });

  const status = event.event === 'refund.processed' ? 'COMPLETED'
    : event.event === 'refund.failed' ? 'FAILED' : 'PENDING';
  const error = refund?.error?.description || refund?.error_description || '';

  // A late "created"/"failed" event must never overwrite a processed refund.
  const set = { refundId: refundId || undefined };
  if (status === 'COMPLETED') Object.assign(set, { refundStatus: 'COMPLETED', refundError: null });
  else if (status === 'FAILED') Object.assign(set, { refundStatus: 'FAILED', refundError: error || 'Razorpay refund failed.' });
  else set.refundError = error || null;

  return {
    condition: status === 'COMPLETED' ? { $or: or } : { $or: or, refundStatus: { $ne: 'COMPLETED' } },
    set,
    status,
  };
}
