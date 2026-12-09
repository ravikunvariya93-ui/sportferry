// booking-utils imports the Booking model (which pulls in Mongoose/bson ESM).
// Mock it so this suite doesn't need a Mongo driver.
jest.mock('@/models/Booking', () => ({
  __esModule: true,
  default: {
    find: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
  },
}));

jest.mock('@/lib/refunds', () => ({
  __esModule: true,
  executeRefund: jest.fn(),
}));

jest.mock('@/lib/refundQueue', () => {
  const actual = jest.requireActual('@/lib/refundQueue');
  return { __esModule: true, ...actual, runDueRefunds: jest.fn() };
});

jest.mock('@/lib/platformSettings', () => ({
  __esModule: true,
  autoConfirmEnabled: jest.fn(async () => true),
  loadPlatformSettings: jest.fn(),
}));

import Booking from '@/models/Booking';
import { executeRefund } from '@/lib/refunds';
import { autoConfirmEnabled } from '@/lib/platformSettings';
import { autoConfirmIfReady, releaseExpiredPendingBookings, cleanupExpiredPayments } from '@/lib/booking-utils';

describe('autoConfirmIfReady', () => {
  const args = ['venue1', new Date('2099-01-10T00:00:00Z'), '18:00', '19:00', 1, {}];

  function mockBookings(rows) {
    // Supports both call shapes: with a session (query.session(s).lean())
    // and without one (query.lean()).
    Booking.find.mockReturnValue({
      lean: async () => rows,
      session: () => ({ lean: async () => rows }),
    });
  }

  beforeEach(() => {
    Booking.find.mockReset();
    Booking.updateMany.mockReset();
    Booking.updateMany.mockResolvedValue({});
  });

  it('does NOT confirm a lone full side (6 players) below the 8-player bar', async () => {
    mockBookings([{ teamSide: 1, playersCount: 6, status: 'PENDING' }]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(false);
    expect(Booking.updateMany).not.toHaveBeenCalled();
  });

  it('does NOT confirm a full side plus one player (7 total)', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 6, status: 'PENDING' },
      { teamSide: 2, playersCount: 1, status: 'PENDING' },
    ]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(false);
    expect(Booking.updateMany).not.toHaveBeenCalled();
  });

  it('confirms on 8 players in total, whatever the split (4 + 4)', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 4, status: 'PENDING' },
      { teamSide: 2, playersCount: 4, status: 'PENDING' },
    ]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(true);
    expect(Booking.updateMany).toHaveBeenCalledTimes(1);
  });

  it('confirms on 8 players in total, whatever the split (6 + 2)', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 6, status: 'PENDING' },
      { teamSide: 2, playersCount: 2, status: 'PENDING' },
    ]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(true);
    expect(Booking.updateMany).toHaveBeenCalledTimes(1);
  });

  it('does NOT confirm below 8 players on the turf (6 + 1)', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 6, status: 'PENDING' },
      { teamSide: 2, playersCount: 1, status: 'PENDING' },
    ]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(false);
    expect(Booking.updateMany).not.toHaveBeenCalled();
  });

  it('does NOT confirm a lone 7-player side', async () => {
    mockBookings([{ teamSide: 1, playersCount: 7, status: 'PENDING' }]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(false);
    expect(Booking.updateMany).not.toHaveBeenCalled();
  });

  it('confirms on 8 players in total even as individuals (5 + 3)', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 5, status: 'PENDING' },
      { teamSide: 2, playersCount: 3, status: 'PENDING' },
    ]);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(true);
    expect(Booking.updateMany).toHaveBeenCalledTimes(1);
  });

  it('respects the platform auto-confirm switch', async () => {
    mockBookings([
      { teamSide: 1, playersCount: 4, status: 'PENDING' },
      { teamSide: 2, playersCount: 4, status: 'PENDING' },
    ]);
    autoConfirmEnabled.mockResolvedValueOnce(false);
    const confirmed = await autoConfirmIfReady(...args);
    expect(confirmed).toBe(false);
    expect(Booking.updateMany).not.toHaveBeenCalled();
  });
});

describe('releaseExpiredPendingBookings', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const past = {
    _id: 'b1',
    status: 'PENDING',
    bookingType: 'ONLINE',
    totalAmount: 1200,
    date: new Date('2020-01-01T00:00:00Z'),
    startTime: '18:00',
  };

  function mockPending(rows) {
    // Chainable sort/limit/lean like a real Mongoose query.
    Booking.find.mockReturnValue({
      sort: () => ({
        limit: () => ({ lean: async () => rows }),
        lean: async () => rows,
      }),
      lean: async () => rows,
    });
  }

  beforeEach(() => {
    Booking.find.mockReset();
    Booking.findOneAndUpdate.mockReset();
    Booking.updateOne.mockReset();
    executeRefund.mockReset();
    Booking.updateOne.mockResolvedValue({});
    executeRefund.mockResolvedValue({ status: 'COMPLETED', refundId: 'rfnd_1' });
    Booking.findOneAndUpdate.mockReturnValue({ lean: async () => ({ ...past, status: 'CANCELLED' }) });
  });

  it('cancels a past PENDING booking and refunds the player in full', async () => {
    mockPending([past]);

    const released = await releaseExpiredPendingBookings({ user: 'u1' }, now);

    expect(released).toBe(1);
    expect(Booking.find).toHaveBeenCalledWith(expect.objectContaining({
      user: 'u1',
      status: 'PENDING',
      date: { $lte: expect.any(Date) },
    }));
    const [, update] = Booking.findOneAndUpdate.mock.calls[0];
    expect(update.$set).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'ADMIN',
      refundPercent: 100,
      refundAmount: 1200,
    });
    expect(executeRefund).toHaveBeenCalledWith(expect.objectContaining({ _id: 'b1' }), 1200);
    expect(Booking.updateOne).toHaveBeenCalledWith(
      { _id: 'b1' },
      { $set: expect.objectContaining({
        refundStatus: 'COMPLETED',
        refundId: 'rfnd_1',
        refundError: null,
        refundAttempts: 1,
        refundLastAttemptAt: expect.any(Date),
        refundNextAttemptAt: null,
      }) }
    );
  });

  it('leaves a booking whose slot has not started alone', async () => {
    mockPending([{ ...past, date: new Date('2030-01-01T00:00:00Z') }]);

    const released = await releaseExpiredPendingBookings({}, now);

    expect(released).toBe(0);
    expect(Booking.findOneAndUpdate).not.toHaveBeenCalled();
    expect(executeRefund).not.toHaveBeenCalled();
  });

  it('does not refund an offline walk-in', async () => {
    mockPending([{ ...past, bookingType: 'OFFLINE' }]);
    executeRefund.mockResolvedValue({ status: 'NONE' });

    await releaseExpiredPendingBookings({}, now);

    expect(executeRefund).toHaveBeenCalledWith(expect.objectContaining({ _id: 'b1' }), 0);
  });

  it('skips a booking another request already claimed', async () => {
    mockPending([past]);
    Booking.findOneAndUpdate.mockReturnValue({ lean: async () => null });

    const released = await releaseExpiredPendingBookings({}, now);

    expect(released).toBe(0);
    expect(executeRefund).not.toHaveBeenCalled();
    expect(Booking.updateOne).not.toHaveBeenCalled();
  });
});

describe('cleanupExpiredPayments', () => {
  beforeEach(() => {
    Booking.deleteMany.mockReset();
  });

  it('deletes payment holds older than 15 minutes', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now.getTime());
    const session = {};
    const query = { session: jest.fn().mockReturnThis() };
    Booking.deleteMany.mockReturnValue(query);

    await cleanupExpiredPayments(session);

    expect(Booking.deleteMany).toHaveBeenCalledWith({
      status: 'PAYMENT_PENDING',
      createdAt: { $lt: new Date('2025-12-31T23:45:00Z') },
    });
    expect(query.session).toHaveBeenCalledWith(session);
    nowSpy.mockRestore();
  });
});
