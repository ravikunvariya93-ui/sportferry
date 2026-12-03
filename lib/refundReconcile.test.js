import { refundUpdateForEvent } from '@/lib/refundReconcile';

const event = (name, refund = {}) => ({
  event: name,
  payload: {
    refund: {
      entity: {
        id: 'rfnd_1',
        payment_id: 'pay_1',
        status: 'processed',
        ...refund,
      },
    },
  },
});

describe('refundUpdateForEvent', () => {
  it('marks a processed refund COMPLETED and clears the error', () => {
    expect(refundUpdateForEvent(event('refund.processed'))).toEqual({
      condition: { $or: [{ paymentId: 'pay_1' }, { refundId: 'rfnd_1' }] },
      set: { refundId: 'rfnd_1', refundStatus: 'COMPLETED', refundError: null },
      status: 'COMPLETED',
    });
  });

  it('records the gateway error for a failed refund', () => {
    const update = refundUpdateForEvent(event('refund.failed', {
      status: 'failed',
      error: { description: 'Insufficient balance' },
    }));
    expect(update.status).toBe('FAILED');
    expect(update.set).toMatchObject({ refundStatus: 'FAILED', refundError: 'Insufficient balance' });
    expect(update.condition.refundStatus).toEqual({ $ne: 'COMPLETED' });
  });

  it('does not overwrite a completed refund with a late created event', () => {
    const update = refundUpdateForEvent(event('refund.created'));
    expect(update.status).toBe('PENDING');
    expect(update.set.refundStatus).toBeUndefined();
    expect(update.condition.refundStatus).toEqual({ $ne: 'COMPLETED' });
  });

  it('ignores unrelated and anonymous events', () => {
    expect(refundUpdateForEvent(event('payment.captured'))).toBeNull();
    expect(refundUpdateForEvent({ event: 'refund.processed', payload: {} })).toBeNull();
  });
});
