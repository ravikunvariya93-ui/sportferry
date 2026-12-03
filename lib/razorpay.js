import Razorpay from 'razorpay';

/**
 * Single place that talks to Razorpay.
 *
 * The app creates orders, captures payments and refunds money — all of it
 * through this module so the credentials, the error shape and the
 * "did the money actually move" bookkeeping stay in one file.
 */

export function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

/** @returns {Razorpay | null} null when payments are not configured. */
export function getRazorpay() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  return new Razorpay({ key_id, key_secret });
}

/** Turn a Razorpay error into a stable code and a retry recommendation. */
function classifyRefundError(error) {
  // Razorpay SDK rejects with { error: { code, description } }; raw fetch
  // responses put the same fields at the top level.
  const detail = error?.error || error;
  const message = String(detail?.description || detail?.message || error || 'Refund failed.');
  const lower = message.toLowerCase();
  let code = 'UNKNOWN';

  if (/not enough balance|insufficient balance/.test(lower)) code = 'INSUFFICIENT_BALANCE';
  else if (/access is forbidden|refunds cannot be created on your account|refunds are disabled/.test(lower)) code = 'REFUNDS_DISABLED';
  else if (/duplicate receipt|already been refunded|already refunded|fully refunded|already processed/.test(lower)) code = 'ALREADY_REFUNDED';
  else if (/another payment operation is in progress|try again|server error|timeout|network/i.test(message)) code = 'TRANSIENT';

  return {
    code,
    retryable: code === 'INSUFFICIENT_BALANCE' || code === 'TRANSIENT',
    error: message,
  };
}

const basicAuth = () => `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;

/** Fetch refunds already created for a payment — the anti-double-refund check. */
export async function fetchPaymentRefunds(paymentId) {
  if (!isRazorpayConfigured()) return { ok: false, ...classifyRefundError('Payments are not configured.') };
  if (!paymentId) return { ok: false, ...classifyRefundError('No payment id on this booking.') };

  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refunds?count=100`, {
      headers: { Authorization: basicAuth() },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, ...classifyRefundError(data?.error || data) };
    return { ok: true, refunds: data?.items || [] };
  } catch (err) {
    return { ok: false, ...classifyRefundError(err) };
  }
}

/**
 * Refund a captured payment. `receipt` is Razorpay's idempotency key — always
 * pass the same value for the same booking so a retried request cannot create
 * a second refund.
 *
 * @param {string} paymentId Razorpay payment id (pay_…).
 * @param {number} amountRupees Amount to refund in rupees (converted to paise).
 * @param {{ receipt?: string, notes?: object }} [options]
 * @returns {Promise<{ ok: boolean, refundId?: string, status?: string, error?: string, code?: string, retryable?: boolean }>}
 */
export async function refundPayment(paymentId, amountRupees, options = {}) {
  if (!isRazorpayConfigured()) return { ok: false, ...classifyRefundError('Payments are not configured.') };
  if (!paymentId) return { ok: false, ...classifyRefundError('No payment id on this booking.') };

  const amount = Math.round(Number(amountRupees) * 100);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, ...classifyRefundError('Invalid refund amount.') };
  }

  const payload = { amount };
  if (options.receipt) payload.receipt = options.receipt;
  if (options.notes) payload.notes = options.notes;

  try {
    // Raw HTTP keeps Razorpay's error description; the SDK drops it.
    const res = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
      method: 'POST',
      headers: { Authorization: basicAuth(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, ...classifyRefundError(data?.error || data) };
    return { ok: true, refundId: data?.id, status: data?.status };
  } catch (err) {
    return { ok: false, ...classifyRefundError(err) };
  }
}

/**
 * Fetch a payment from Razorpay.
 *
 * @returns {Promise<{ ok: boolean, payment?: object, error?: string }>}
 */
export async function fetchPayment(paymentId) {
  const razorpay = getRazorpay();
  if (!razorpay) return { ok: false, error: 'Payments are not configured.' };
  if (!paymentId) return { ok: false, error: 'Missing payment id.' };

  try {
    const payment = await razorpay.payments.fetch(paymentId);
    return { ok: true, payment };
  } catch (err) {
    return { ok: false, error: err?.message || 'Could not fetch payment.' };
  }
}

/**
 * True when a Razorpay payment has actually been captured (money in).
 * @param {object} payment Razorpay payment object.
 */
export function isCaptured(payment) {
  return Boolean(payment) && payment.status === 'captured';
}
