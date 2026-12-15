import Booking from '@/models/Booking';
import { executeRefund } from './refunds';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const FAST_BACKOFF = [5 * MINUTE, 15 * MINUTE, HOUR, 6 * HOUR, 24 * HOUR];
const SLOW_BACKOFF = [15 * MINUTE, HOUR, 6 * HOUR, 24 * HOUR];

/** Next automatic retry time; null when the refund is finished. */
export function nextRefundAttempt(now, attempts, result) {
  if (result.status === 'COMPLETED' || result.status === 'NONE') return null;

  const schedule = result.retryable === false || result.code === 'REFUNDS_DISABLED'
    // No daily cap: account-level refusals (balance, key restrictions) clear
    // outside our control, so the refund must still be attempted every few
    // hours when Razorpay allows it again.
    ? [...SLOW_BACKOFF, 6 * HOUR]
    : FAST_BACKOFF;
  const index = Math.min(Math.max(0, (Number(attempts) || 1) - 1), schedule.length - 1);
  return new Date(now.getTime() + schedule[index]);
}

/** Fields every refund write path should persist after an attempt. */
export function refundFieldsAfterAttempt(result, previousAttempts = 0, now = new Date()) {
  const attempts = (Number(previousAttempts) || 0) + 1;
  const needsRetry = result.status === 'FAILED' || result.status === 'PENDING';
  const fields = {
    refundStatus: result.status,
    refundError: result.error || null,
    refundAttempts: attempts,
    refundLastAttemptAt: now,
    refundNextAttemptAt: needsRetry ? nextRefundAttempt(now, attempts, result) : null,
  };
  if (result.refundId) fields.refundId = result.refundId;
  return fields;
}

/**
 * Retry failed/pending refunds that are due. Bounded per call; callers already
 * run on read paths, so this needs no cron. Atomic claim prevents concurrent
 * reads from refunding the same payment twice.
 */
export async function runDueRefunds({ filter = {}, now = new Date(), limit = 5 } = {}) {
  const stalePending = new Date(now.getTime() - 15 * MINUTE);
  const due = await Booking.find({
    ...filter,
    status: 'CANCELLED',
    refundAmount: { $gt: 0 },
    paymentId: { $ne: null },
    $or: [
      {
        refundStatus: 'FAILED',
        $or: [
          { refundNextAttemptAt: { $lte: now } },
          { refundNextAttemptAt: { $exists: false } },
          { refundNextAttemptAt: null },
        ],
      },
      {
        refundStatus: 'PENDING',
        $or: [
          { refundLastAttemptAt: { $lte: stalePending } },
          { refundLastAttemptAt: { $exists: false } },
          { refundLastAttemptAt: null },
        ],
      },
    ],
  })
    .sort({ refundNextAttemptAt: 1 })
    .limit(limit)
    .lean();

  let attempted = 0;
  for (const booking of due) {
    const claimed = await Booking.findOneAndUpdate(
      { _id: booking._id, refundStatus: { $in: ['FAILED', 'PENDING'] } },
      { $set: { refundStatus: 'PENDING', refundLastAttemptAt: now } },
      { new: true }
    ).lean();
    if (!claimed) continue;

    attempted += 1;
    const result = await executeRefund(claimed, claimed.refundAmount);
    await Booking.updateOne(
      { _id: booking._id },
      { $set: refundFieldsAfterAttempt(result, claimed.refundAttempts || 0, now) }
    );
  }

  return attempted;
}
