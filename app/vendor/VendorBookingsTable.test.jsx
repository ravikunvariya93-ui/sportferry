import { filterVendorBookings } from './VendorBookingsTable';

const rows = [
  { id: 'a', userName: 'Amit Shah', venueId: 'v1', venueName: 'Sky Turf', dateISO: '2026-11-20', dateStr: '20-11-2026', slot: '18:00 – 19:00', status: 'CONFIRMED', bookingType: 'ONLINE', classification: 'TEAM' },
  { id: 'b', userName: 'Rahul Mehta', venueId: 'v2', venueName: 'Arena', dateISO: '2026-11-25', dateStr: '25-11-2026', slot: '10:00 – 11:00', status: 'PENDING', bookingType: 'OFFLINE', classification: 'SOLO' },
  { id: 'c', userName: 'Karan Shah', venueId: 'v1', venueName: 'Sky Turf', dateISO: '2026-11-28', dateStr: '28-11-2026', slot: '20:00 – 21:00', status: 'CANCELLED', bookingType: 'ONLINE', classification: 'GROUP' },
];

describe('filterVendorBookings', () => {
  it('returns all rows with empty filters', () => {
    expect(filterVendorBookings(rows, {})).toHaveLength(3);
  });

  it('filters by status, venue, type and category', () => {
    expect(filterVendorBookings(rows, { status: 'CONFIRMED' }).map(r => r.id)).toEqual(['a']);
    expect(filterVendorBookings(rows, { venueId: 'v1' }).map(r => r.id)).toEqual(['a', 'c']);
    expect(filterVendorBookings(rows, { bookingType: 'OFFLINE' }).map(r => r.id)).toEqual(['b']);
    expect(filterVendorBookings(rows, { classification: 'SOLO' }).map(r => r.id)).toEqual(['b']);
  });

  it('filters by IST date range', () => {
    expect(filterVendorBookings(rows, { dateFrom: '2026-11-25' }).map(r => r.id)).toEqual(['b', 'c']);
    expect(filterVendorBookings(rows, { dateFrom: '2026-11-20', dateTo: '2026-11-25' }).map(r => r.id)).toEqual(['a', 'b']);
  });

  it('searches customer, venue, slot and the canonical date', () => {
    expect(filterVendorBookings(rows, { search: 'shah' }).map(r => r.id)).toEqual(['a', 'c']);
    expect(filterVendorBookings(rows, { search: 'arena' }).map(r => r.id)).toEqual(['b']);
    expect(filterVendorBookings(rows, { search: '20:00' }).map(r => r.id)).toEqual(['c']);
    expect(filterVendorBookings(rows, { search: '25-11-2026' }).map(r => r.id)).toEqual(['b']);
    expect(filterVendorBookings(rows, { search: '  ' })).toHaveLength(3);
  });

  it('combines filters', () => {
    expect(filterVendorBookings(rows, { status: 'ALL', venueId: 'v1', dateFrom: '2026-11-21' }).map(r => r.id)).toEqual(['c']);
  });
});
