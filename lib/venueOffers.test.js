// venueOffers pulls in models + the DB connection; the rule under test is pure.
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/models/VendorOffer', () => ({ __esModule: true, default: { find: jest.fn() } }));
jest.mock('@/models/Venue', () => ({ __esModule: true, default: {} }));
jest.mock('@/models/User', () => ({ __esModule: true, default: { find: jest.fn() } }));

import { blockedOwnerIds } from '@/lib/venueOffers';

describe('blockedOwnerIds', () => {
  it('flags a suspended owner even through a plain block', () => {
    const ids = blockedOwnerIds([
      { _id: 'owner1', blocked: false, suspensionReason: 'SUSPENDED' },
      { _id: 'owner2', blocked: true, suspensionReason: '' },
      { _id: 'owner3', blocked: false, suspensionReason: '' },
    ]);
    expect([...ids].sort()).toEqual(['owner1', 'owner2']);
  });

  it('is empty when nobody is blocked', () => {
    expect(blockedOwnerIds([{ _id: 'a' }, { _id: 'b', blocked: false }]).size).toBe(0);
    expect(blockedOwnerIds([]).size).toBe(0);
    expect(blockedOwnerIds(undefined).size).toBe(0);
  });

  it('stringifies ObjectId-like ids so they compare with venue owners', () => {
    const oid = { toString: () => 'abc123' };
    expect(blockedOwnerIds([{ _id: oid, blocked: true }]).has('abc123')).toBe(true);
  });
});
