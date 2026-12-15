jest.mock('@/models/Booking', () => ({
  __esModule: true,
  default: {
    find: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
  },
}));

jest.mock('@/lib/refunds', () => ({
  __esModule: true,
  executeRefund: jest.fn(),
}));

import Booking from '@/models/Booking';
import { executeRefund } from '@/lib/refunds';
import { nextRefundAttempt, refundFieldsAfterAttempt, runDueRefunds } from '@/lib/refundQueue';

const now = new Date('2026-12-03T10:00:00Z');
const minutes = (n) => n * 60 * 1000;

describe('refund retry schedule', () => {
  it('clears the schedule after success and backs off after failure', () => {
    expect(nextRefundAttempt(now, 1, { status: 'COMPLETED' })).toBeNull();
    expect(nextRefundAttempt(now, 1, { status: 'FAILED', retryable: true }).getTime())
      .toBe(now.getTime() + minutes(5));
    expect(nextRefundAttempt(now, 1, { status: 'FAILED', retryable: false }).getTime())
      .toBe(now.getTime() + minutes(15));
    expect(nextRefundAttempt(now, 50, { status: 'FAILED', retryable: true }).getTime())
      .toBe(now.getTime() + 24 * 60 * minutes(1));
  });

  it('keeps slow auto-retry when Razorpay refunds are disabled for the key', () => {
    const result = { status: 'FAILED', error: 'Access is forbidden', code: 'REFUNDS_DISABLED', retryable: false };
    expect(nextRefundAttempt(now, 1, result).getTime()).toBe(now.getTime() + minutes(15));
    expect(nextRefundAttempt(now, 50, result).getTime()).toBe(now.getTime() + 6 * 60 * minutes(1));
    expect(refundFieldsAfterAttempt(result, 0, now)).toMatchObject({
      refundStatus: 'FAILED',
      refundNextAttemptAt: expect.any(Date),
    });
  });

  it('builds the persisted fields for success and failure', () => {
    expect(refundFieldsAfterAttempt({ status: 'COMPLETED', refundId: 'rfnd_1' }, 2, now)).toEqual({
      refundStatus: 'COMPLETED',
      refundError: null,
      refundAttempts: 3,
      refundLastAttemptAt: now,
      refundNextAttemptAt: null,
      refundId: 'rfnd_1',
    });
    expect(refundFieldsAfterAttempt({ status: 'FAILED', error: 'Access is forbidden' }, 0, now))
      .toMatchObject({
        refundStatus: 'FAILED',
        refundError: 'Access is forbidden',
        refundAttempts: 1,
        refundNextAttemptAt: expect.any(Date),
      });
  });
});

describe('runDueRefunds', () => {
  beforeEach(() => {
    Booking.find.mockReset();
    Booking.findOneAndUpdate.mockReset();
    Booking.updateOne.mockReset();
    executeRefund.mockReset();
  });

  const mockDue = (rows) => {
    Booking.find.mockReturnValue({
      sort: () => ({ limit: () => ({ lean: async () => rows }) }),
    });
  };

  it('claims and retries a due failed refund', async () => {
    const row = { _id: 'b1', refundAmount: 100, refundStatus: 'FAILED', refundAttempts: 1 };
    mockDue([row]);
    Booking.findOneAndUpdate.mockReturnValue({ lean: async () => row });
    executeRefund.mockResolvedValue({ status: 'COMPLETED', refundId: 'rfnd_1' });

    expect(await runDueRefunds({ now })).toBe(1);
    expect(Booking.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'b1', refundStatus: { $in: ['FAILED', 'PENDING'] } },
      { $set: { refundStatus: 'PENDING', refundLastAttemptAt: now } },
      { new: true }
    );
    expect(Booking.updateOne).toHaveBeenCalledWith(
      { _id: 'b1' },
      { $set: expect.objectContaining({ refundStatus: 'COMPLETED', refundId: 'rfnd_1' }) }
    );
  });

  it('skips a row another request already claimed', async () => {
    mockDue([{ _id: 'b1', refundAmount: 100, refundStatus: 'FAILED' }]);
    Booking.findOneAndUpdate.mockReturnValue({ lean: async () => null });
    expect(await runDueRefunds({ now })).toBe(0);
    expect(executeRefund).not.toHaveBeenCalled();
  });
});
