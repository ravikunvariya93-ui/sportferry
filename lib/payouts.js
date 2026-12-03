/**
 * Vendor payable math for admin settlements. Pure — no DB.
 *
 * Gross is the sum of a vendor's confirmed online bookings; the platform keeps
 * `commissionPercent`; the vendor is owed the rest. Anything already settled
 * (a completed/processing PayoutBatch or a completed withdrawal) is subtracted.
 */

import { COMMISSION_PERCENT } from './constants';

export function commissionOf(gross, commissionPercent) {
  return Math.round((Number(gross) || 0) * (Number(commissionPercent) || 0) / 100);
}

/**
 * Amount already paid or committed to a vendor.
 *
 * A batch and a withdrawal can describe the *same* money: an admin settles a
 * withdrawal request by recording a payout batch (manual transfer) and vice
 * versa. Counting both would subtract it twice and make the vendor look
 * overpaid, so the larger of the two totals is used — the platform never pays
 * more than the settlement record shows.
 */
export function settledAmountForVendor({ withdrawals = [], batches = [] } = {}) {
  const fromWithdrawals = withdrawals
    .filter(w => ['PENDING', 'PROCESSING', 'COMPLETED'].includes(w.status))
    .reduce((sum, w) => sum + (w.netAmount || 0), 0);
  const fromBatches = batches
    .filter(b => ['COMPLETED', 'PROCESSING'].includes(b.status))
    .reduce((sum, b) => sum + (b.settledAmount ?? b.net ?? 0), 0);
  return Math.max(fromWithdrawals, fromBatches);
}

/**
 * A booking's commission as charged at booking time.
 *
 * Every booking snapshots `commissionPercent`/`commissionAmount` when it is
 * created. Earnings and payables must use that snapshot, not today's constant —
 * otherwise changing `COMMISSION_PERCENT` silently restates the past and the
 * player, vendor and admin screens disagree about the same booking.
 *
 * @param {object} booking Booking doc/lean (needs totalAmount, optional snapshot)
 * @param {number} [fallbackPercent]
 * @returns {{ amount: number, percent: number }}
 */
export function bookingCommission(booking, fallbackPercent = COMMISSION_PERCENT) {
  const total = Number(booking?.totalAmount) || 0;
  const percent = Number.isFinite(Number(booking?.commissionPercent))
    ? Number(booking.commissionPercent)
    : fallbackPercent;
  const amount = Number.isFinite(Number(booking?.commissionAmount)) && booking?.commissionAmount !== 0
    ? Number(booking.commissionAmount)
    : commissionOf(total, percent);
  return { amount, percent };
}

/**
 * Build payable rows from grouped aggregation results, where commission was
 * already summed per booking inside MongoDB.
 * @param {Array} rows `{ vendorId, bookings, gross, commission, venueName? }`
 * @param {Record<string, number>} settledByVendor vendorId → net already settled
 */
export function payablesFromAggregates(rows = [], settledByVendor = {}) {
  return rows.map((row) => {
    const gross = Number(row.gross) || 0;
    const commission = Number(row.commission) || 0;
    const net = gross - commission;
    const settled = Number(settledByVendor[String(row.vendorId)]) || 0;
    return {
      vendorId: String(row.vendorId),
      bookings: Number(row.bookings) || 0,
      gross,
      commission,
      net,
      payable: Math.max(0, net - settled),
      venueName: row.venueName || '',
    };
  });
}

/**
 * @param {object} args
 * @param {Array} args.bookings Confirmed online bookings, each `{ vendorId, totalAmount, commissionAmount?, commissionPercent? }`.
 * @param {Record<string, number>} [args.settledByVendor] vendorId → net already settled.
 * @param {number} [args.commissionPercent] Fallback for bookings without a snapshot.
 * @returns {Array<{ vendorId, bookings, gross, commission, net, payable }>}
 */
export function computeVendorPayables({ bookings = [], settledByVendor = {}, commissionPercent = COMMISSION_PERCENT }) {
  const map = new Map();
  for (const b of bookings) {
    const vendorId = b.vendorId != null ? String(b.vendorId) : null;
    if (!vendorId) continue;
    if (!map.has(vendorId)) map.set(vendorId, { vendorId, bookings: 0, gross: 0, commission: 0 });
    const row = map.get(vendorId);
    row.bookings += 1;
    row.gross += Number(b.totalAmount) || 0;
    // Sum the per-booking snapshot so history is never restated.
    row.commission += bookingCommission(b, commissionPercent).amount;
  }

  return [...map.values()].map((row) => {
    const net = row.gross - row.commission;
    const settled = Number(settledByVendor[row.vendorId]) || 0;
    return { ...row, net, payable: Math.max(0, net - settled) };
  });
}
