// profileData pulls in mongoose models; mock them so the pure stats helper can
// be tested without a database.
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/models/User', () => ({ __esModule: true, default: {} }));
jest.mock('@/models/Booking', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/booking-utils', () => ({ __esModule: true, releaseExpiredPendingBookings: jest.fn() }));

import { summarizePlayerBookings } from '@/lib/profileData';

describe('summarizePlayerBookings', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  // Slot start in IST for a booking date + "HH:mm".
  const booking = (over = {}) => ({
    status: 'CONFIRMED',
    bookingType: 'ONLINE',
    date: new Date('2026-12-02T00:00:00Z'),
    startTime: '18:00',
    venue: { _id: 'v1' },
    ...over,
  });

  it('splits upcoming and played at the slot start, not the slot end', () => {
    const stats = summarizePlayerBookings([
      booking({ startTime: '20:00' }), // 20:00 IST, still ahead at 17:30 IST
      booking({ startTime: '10:00' }), // already started
    ], now);
    expect(stats.upcoming).toBe(1);
    expect(stats.gamesPlayed).toBe(1);
  });

  it('ignores cancelled and unpaid holds', () => {
    const stats = summarizePlayerBookings([
      booking({ status: 'CANCELLED' }),
      booking({ status: 'PAYMENT_PENDING' }),
      booking({ startTime: '20:00' }),
    ], now);
    expect(stats.gamesPlayed).toBe(0);
    expect(stats.upcoming).toBe(1);
  });

  it('counts distinct venues, tolerating populated and raw ids', () => {
    const stats = summarizePlayerBookings([
      booking({ venue: { _id: 'v1' } }),
      booking({ venue: 'v1' }),
      booking({ venue: { _id: 'v2' } }),
    ], now);
    expect(stats.venues).toBe(2);
  });

  it('returns zeros for an empty history', () => {
    expect(summarizePlayerBookings([], now)).toEqual({ gamesPlayed: 0, upcoming: 0, venues: 0 });
    expect(summarizePlayerBookings(undefined, now)).toEqual({ gamesPlayed: 0, upcoming: 0, venues: 0 });
  });
});
