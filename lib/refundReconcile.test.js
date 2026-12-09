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
      condition: { $or: [{ refundId: 'rfnd_1' }] },
      set: { refundId: 'rfnd_1', refundStatus: 'COMPLETED', refundError: null },
      status: 'COMPLETED',
    });
  });

  it('prefers the booking id embedded in refund notes', () => {
    const bookingId = '6b1235742c5044f33e628c95';
    const update = refundUpdateForEvent(event('refund.processed', { notes: { bookingId } }));
    expect(update.condition.$or).toEqual([{ _id: bookingId }, { refundId: 'rfnd_1' }]);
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
