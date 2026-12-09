/** @jest-environment node */
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ auth: jest.fn(), hasRole: jest.fn() }));

import { parseBookingId } from './route';

const ID = '6b17b3d4caeddc9f718ca1d4';

describe('parseBookingId', () => {
  it('accepts a raw booking id', () => {
    expect(parseBookingId(ID)).toBe(ID);
    expect(parseBookingId(`  ${ID}  `)).toBe(ID);
  });

  it('accepts the link encoded in an e-ticket QR', () => {
    expect(parseBookingId(`http://localhost:3000/bookings/${ID}`)).toBe(ID);
    expect(parseBookingId(`https://sportferry.com/bookings/${ID}/`)).toBe(ID);
    expect(parseBookingId(`https://sportferry.com/bookings/${ID}?ref=qr`)).toBe(ID);
  });

  it('rejects anything that is not a booking id', () => {
    expect(parseBookingId('')).toBeNull();
    expect(parseBookingId('not-a-ticket')).toBeNull();
    expect(parseBookingId(`https://sportferry.com/venue/${ID}`)).toBeNull();
  });
});
