import { fetchPaymentRefunds, refundPayment } from './razorpay';

/**
 * Run the refund a cancellation is owed.
 *
 * `refundAmount` on a booking is only the *intended* amount — this is what
 * actually asks Razorpay to give the money back, and what turns that intent
 * into a `COMPLETED` / `FAILED` / `NONE` status.
 *
 * Every attempt uses a stable Razorpay `receipt`, which is an idempotency key:
 * a retry can never create a second refund for the same booking.
 *
 * @param {object} booking Booking document (needs _id/id, paymentId, bookingType).
 * @param {number} amountRupees Amount to refund in rupees.
 * @returns {Promise<{ status: 'NONE'|'PENDING'|'COMPLETED'|'FAILED', refundId?: string, error?: string, code?: string, retryable?: boolean }>}
 */

const gatewayStatus = (status) => {
  if (status === 'processed') return 'COMPLETED';
  if (status === 'failed') return 'FAILED';
  return 'PENDING';
};

const receiptBase = (booking) => {
  const id = booking?._id?.toString?.() || booking?.id;
  return id ? `sportferry-refund-${id}` : null;
};

const findLiveRefund = (refunds = [], receipt, amountPaise) => (
  refunds.find(r => r.receipt === receipt && r.status !== 'failed')
  || refunds.find(r => Number(r.amount) === amountPaise && r.status !== 'failed')
  || null
);

const fromGatewayRefund = (refund) => {
  const status = gatewayStatus(refund.status);
  if (status === 'FAILED') {
    return { status, refundId: refund.id, error: 'Razorpay reported this refund as failed.' };
  }
  return { status, refundId: refund.id };
};

const failure = (result) => ({
  status: 'FAILED',
  error: result.error || 'Refund failed.',
  code: result.code || 'UNKNOWN',
  retryable: Boolean(result.retryable),
});

export async function executeRefund(booking, amountRupees) {
  const amount = Math.round(Number(amountRupees) || 0);
  if (amount <= 0) return { status: 'NONE' };
  if (booking?.bookingType === 'OFFLINE' || !booking?.paymentId) return { status: 'NONE' };

  const base = receiptBase(booking);
  const amountPaise = amount * 100;
  const existing = await fetchPaymentRefunds(booking.paymentId);
  const refunds = existing.ok ? existing.refunds : [];

  const alreadyCreated = findLiveRefund(refunds, base, amountPaise);
  if (alreadyCreated) return fromGatewayRefund(alreadyCreated);

  // A failed attempt used a receipt already; the retry gets a fresh suffix so
  // Razorpay's duplicate-receipt guard cannot block a legitimate second try.
  const attempts = refunds.filter(r => String(r.receipt || '').startsWith(base || '')).length;
  const receipt = base ? (attempts ? `${base}-${attempts + 1}` : base) : undefined;

  const result = await refundPayment(booking.paymentId, amount, {
    receipt,
    notes: booking?.id ? { bookingId: booking.id } : undefined,
  });

  if (result.ok) {
    const status = gatewayStatus(result.status);
    return status === 'FAILED'
      ? { status, refundId: result.refundId, error: 'Razorpay reported this refund as failed.' }
      : { status, refundId: result.refundId };
  }

  // The create may have succeeded while the response was lost. Re-read before
  // declaring failure so the app never records a phantom FAILED refund.
  if (result.code === 'ALREADY_REFUNDED') {
    const recheck = await fetchPaymentRefunds(booking.paymentId);
    const recovered = recheck.ok ? findLiveRefund(recheck.refunds, receipt, amountPaise) : null;
    if (recovered) return fromGatewayRefund(recovered);
  }

  return failure(result);
}
