import { computeVendorPayables, commissionOf, settledAmountForVendor } from '@/lib/payouts';
import { COMMISSION_PERCENT } from '@/lib/constants';

describe('commissionOf', () => {
  it('applies the shared platform commission and rounds', () => {
    expect(COMMISSION_PERCENT).toBe(20);
    expect(commissionOf(1000, COMMISSION_PERCENT)).toBe(200);
    expect(commissionOf(2496000, COMMISSION_PERCENT)).toBe(499200);
    expect(commissionOf(0, COMMISSION_PERCENT)).toBe(0);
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
    expect(total).toBe(1500);
  });

  it('falls back to net for batches created before settledAmount existed', () => {
    expect(settledAmountForVendor({ batches: [{ status: 'COMPLETED', net: 750 }] })).toBe(750);
  });
});
