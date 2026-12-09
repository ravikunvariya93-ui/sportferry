// lib/refunds.js talks to Razorpay — mock it so the suite needs no network.
jest.mock('@/lib/razorpay', () => ({
  fetchPaymentRefunds: jest.fn(),
  refundPayment: jest.fn(),
}));

import { fetchPaymentRefunds, refundPayment } from '@/lib/razorpay';
import { executeRefund } from '@/lib/refunds';

const booking = { _id: 'b1', id: 'b1', paymentId: 'pay_1', bookingType: 'ONLINE' };

beforeEach(() => {
  fetchPaymentRefunds.mockReset();
  refundPayment.mockReset();
  fetchPaymentRefunds.mockResolvedValue({ ok: true, refunds: [] });
});

describe('executeRefund', () => {
  it('does nothing when there is no amount to refund', async () => {
    expect(await executeRefund({ paymentId: 'pay_1' }, 0)).toEqual({ status: 'NONE' });
    expect(refundPayment).not.toHaveBeenCalled();
  });

  it('does nothing for an offline booking — there is no money to return', async () => {
    expect(await executeRefund({ paymentId: 'pay_1', bookingType: 'OFFLINE' }, 500))
      .toEqual({ status: 'NONE' });
    expect(refundPayment).not.toHaveBeenCalled();
  });

  it('does nothing when the booking has no payment id', async () => {
    expect(await executeRefund({ bookingType: 'ONLINE' }, 500)).toEqual({ status: 'NONE' });
    expect(refundPayment).not.toHaveBeenCalled();
  });

  it('refunds with a stable receipt and reports COMPLETED with the refund id', async () => {
    refundPayment.mockResolvedValue({ ok: true, refundId: 'rfnd_1', status: 'processed' });
    const result = await executeRefund(booking, 1200);
    expect(refundPayment).toHaveBeenCalledWith('pay_1', 1200, {
      receipt: 'sportferry-refund-b1',
      notes: { bookingId: 'b1' },
    });
    expect(result).toEqual({ status: 'COMPLETED', refundId: 'rfnd_1' });
  });

  it('reuses an existing refund instead of creating a second one', async () => {
    fetchPaymentRefunds.mockResolvedValue({ ok: true, refunds: [
      { id: 'rfnd_existing', receipt: 'sportferry-refund-b1', amount: 120000, status: 'processed' },
    ] });
    expect(await executeRefund(booking, 1200)).toEqual({ status: 'COMPLETED', refundId: 'rfnd_existing' });
    expect(refundPayment).not.toHaveBeenCalled();
  });

  it('does not reuse a same-amount refund belonging to another booking', async () => {
    fetchPaymentRefunds.mockResolvedValue({ ok: true, refunds: [
      { id: 'rfnd_other', receipt: 'sportferry-refund-b2', amount: 120000, status: 'processed' },
    ] });
    refundPayment.mockResolvedValue({ ok: true, refundId: 'rfnd_new', status: 'processed' });

    expect(await executeRefund(booking, 1200)).toEqual({ status: 'COMPLETED', refundId: 'rfnd_new' });
    expect(refundPayment).toHaveBeenCalledWith('pay_1', 1200, {
      receipt: 'sportferry-refund-b1',
      notes: { bookingId: 'b1' },
    });
  });

  it('recovers a refund when Razorpay reports a duplicate receipt', async () => {
    refundPayment.mockResolvedValueOnce({ ok: false, code: 'ALREADY_REFUNDED', error: 'Duplicate receipt found' });
    fetchPaymentRefunds
      .mockResolvedValueOnce({ ok: true, refunds: [] })
      .mockResolvedValueOnce({ ok: true, refunds: [
        { id: 'rfnd_recovered', receipt: 'sportferry-refund-b1', amount: 120000, status: 'processed' },
      ] });
    expect(await executeRefund(booking, 1200)).toEqual({ status: 'COMPLETED', refundId: 'rfnd_recovered' });
  });

  it('reports FAILED with the gateway reason when Razorpay refuses', async () => {
    refundPayment.mockResolvedValue({ ok: false, error: 'Access is forbidden', code: 'REFUNDS_DISABLED', retryable: false });
    expect(await executeRefund(booking, 1200)).toEqual({
      status: 'FAILED',
      error: 'Access is forbidden',
      code: 'REFUNDS_DISABLED',
      retryable: false,
    });
  });
});
