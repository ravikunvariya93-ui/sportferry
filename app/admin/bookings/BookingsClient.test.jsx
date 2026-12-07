import React from 'react';
import { render, screen, within, cleanup } from '@testing-library/react';
import BookingsClient from './BookingsClient';

const booking = {
  id: '6b1235742c5044f33e628c95',
  ref: 'SF28C95',
  bookingType: 'OFFLINE',
  userName: 'amarish',
  venueName: 'Sagwadi Royals',
  venueCity: '',
  dateStr: '04-12-2026',
  slot: '16:00 – 17:00',
  turf: 1,
  sport: 'Box Cricket',
  playersCount: 12,
  classification: 'GROUP',
  amount: 0,
  status: 'CONFIRMED',
};

jest.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
jest.mock('@/lib/clientApi', () => ({
  apiFetch: jest.fn((url) => Promise.resolve({
    ok: true,
    json: async () => (url.includes('/api/admin/venues')
      ? { venues: [] }
      : { bookings: [booking], counts: {}, totalPages: 1, total: 1 }),
  })),
}));

afterEach(cleanup);

describe('Admin bookings table', () => {
  it('shows the booking type beside a zero-amount offline booking', async () => {
    render(<BookingsClient />);

    const ref = await screen.findByText('SF28C95');
    expect(screen.getByRole('columnheader', { name: 'Type' })).toBeInTheDocument();
    const row = ref.closest('tr');
    expect(within(row).getByText('Offline')).toBeInTheDocument();
    expect(within(row).getByText('₹0')).toBeInTheDocument();
  });
});
