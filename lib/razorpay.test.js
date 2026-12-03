import { fetchPaymentRefunds, refundPayment } from '@/lib/razorpay';

const jsonResponse = (ok, body) => ({ ok, json: async () => body });

beforeEach(() => {
  process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
  process.env.RAZORPAY_KEY_SECRET = 'secret';
  global.fetch = jest.fn();
});

afterEach(() => {
  delete global.fetch;
});

describe('Razorpay refund helper', () => {
  it('sends the idempotent receipt and notes to Razorpay', async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { id: 'rfnd_1', status: 'processed' }));
    const result = await refundPayment('pay_1', 100, { receipt: 'sportferry-refund-b1', notes: { bookingId: 'b1' } });
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1/refund');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      amount: 10000,
      receipt: 'sportferry-refund-b1',
      notes: { bookingId: 'b1' },
    });
    expect(result).toEqual({ ok: true, refundId: 'rfnd_1', status: 'processed' });
  });

  it('keeps Razorpay error descriptions from the response body', async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, {
      error: { code: 'BAD_REQUEST_ERROR', description: 'Access is forbidden' },
    }));
    expect(await refundPayment('pay_1', 100)).toEqual({
      ok: false,
      code: 'REFUNDS_DISABLED',
      retryable: false,
      error: 'Access is forbidden',
    });
  });

  it('fetches existing refunds for a payment', async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { items: [{ id: 'rfnd_1', status: 'processed' }] }));
    expect(await fetchPaymentRefunds('pay_1')).toEqual({
      ok: true,
      refunds: [{ id: 'rfnd_1', status: 'processed' }],
    });
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.razorpay.com/v1/payments/pay_1/refunds?count=100');
  });
});
