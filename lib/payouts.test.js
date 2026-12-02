import { computeVendorPayables, commissionOf, settledAmountForVendor, bookingCommission } from '@/lib/payouts';
import { COMMISSION_PERCENT } from '@/lib/constants';

describe('commissionOf', () => {
  it('applies the shared platform commission and rounds', () => {
    expect(COMMISSION_PERCENT).toBe(20);
    expect(commissionOf(1000, COMMISSION_PERCENT)).toBe(200);
    expect(commissionOf(2496000, COMMISSION_PERCENT)).toBe(499200);
    expect(commissionOf(0, COMMISSION_PERCENT)).toBe(0);
  });
});

describe('bookingCommission', () => {
  it('uses the snapshot recorded on the booking', () => {
    expect(bookingCommission({ totalAmount: 1000, commissionPercent: 15, commissionAmount: 150 }))
      .toEqual({ amount: 150, percent: 15 });
  });

  it('derives the amount from the snapshot percent when no amount was stored', () => {
    expect(bookingCommission({ totalAmount: 1000, commissionPercent: 10 }))
      .toEqual({ amount: 100, percent: 10 });
  });

  it('falls back to the current rate only for bookings without a snapshot', () => {
    expect(bookingCommission({ totalAmount: 1000 }, 20)).toEqual({ amount: 200, percent: 20 });
  });

  it('keeps history fixed when the platform rate changes', () => {
    const old = { totalAmount: 1000, commissionPercent: 10, commissionAmount: 100 };
    // Even if COMMISSION_PERCENT were 50 now, this booking still reports 100.
    expect(bookingCommission(old, 50).amount).toBe(100);
  });
});

describe('computeVendorPayables', () => {
  const bookings = [
    { vendorId: 'v1', totalAmount: 1000 },
    { vendorId: 'v1', totalAmount: 2000 },
    { vendorId: 'v2', totalAmount: 500 },
    { vendorId: null, totalAmount: 999 }, // ignored (no vendor)
  ];

  it(`groups by vendor and applies the ${COMMISSION_PERCENT}% commission`, () => {
    const rows = computeVendorPayables({ bookings });
    const v1 = rows.find(r => r.vendorId === 'v1');
    expect(v1).toMatchObject({ bookings: 2, gross: 3000, commission: 600, net: 2400, payable: 2400 });
    const v2 = rows.find(r => r.vendorId === 'v2');
    expect(v2).toMatchObject({ bookings: 1, gross: 500, net: 400, payable: 400 });
    expect(rows).toHaveLength(2);
  });

  it('sums per-booking snapshots instead of re-applying today\'s rate', () => {
    const rows = computeVendorPayables({
      bookings: [
        { vendorId: 'v1', totalAmount: 1000, commissionPercent: 10, commissionAmount: 100 },
        { vendorId: 'v1', totalAmount: 1000, commissionPercent: 10, commissionAmount: 100 },
      ],
      commissionPercent: 50,
    });
    expect(rows[0]).toMatchObject({ gross: 2000, commission: 200, net: 1800, payable: 1800 });
  });

  it('subtracts already-settled amounts from the payable', () => {
    const rows = computeVendorPayables({ bookings, settledByVendor: { v1: 1000 } });
    expect(rows.find(r => r.vendorId === 'v1').payable).toBe(1400);
  });

  it('never returns a negative payable', () => {
    const rows = computeVendorPayables({ bookings, settledByVendor: { v2: 99999 } });
    expect(rows.find(r => r.vendorId === 'v2').payable).toBe(0);
  });
});

describe('settledAmountForVendor', () => {
  it('counts live withdrawals and settled batches, ignoring rejected/old states', () => {
    const total = settledAmountForVendor({
      withdrawals: [
        { status: 'PENDING', netAmount: 100 },
        { status: 'PROCESSING', netAmount: 200 },
        { status: 'COMPLETED', netAmount: 300 },
        { status: 'REJECTED', netAmount: 999 },
      ],
      batches: [
        { status: 'PROCESSING', settledAmount: 400 },
        { status: 'COMPLETED', settledAmount: 500 },
        { status: 'FAILED', net: 999 },
      ],
    });
    // withdrawals 600 vs batches 900 — the batch record settles more of it.
    expect(total).toBe(900);
  });

  it('does not double-subtract when a batch settles a withdrawal request', () => {
    const total = settledAmountForVendor({
      withdrawals: [{ status: 'COMPLETED', netAmount: 1000 }],
      batches: [{ status: 'COMPLETED', settledAmount: 1000 }],
    });
    expect(total).toBe(1000);
  });

  it('a rejected withdrawal frees the balance again', () => {
    expect(settledAmountForVendor({ withdrawals: [{ status: 'REJECTED', netAmount: 1000 }] })).toBe(0);
  });

  it('falls back to net for batches created before settledAmount existed', () => {
    expect(settledAmountForVendor({ batches: [{ status: 'COMPLETED', net: 750 }] })).toBe(750);
  });
});
