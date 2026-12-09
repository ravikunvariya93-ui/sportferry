import React from 'react';
import { render, screen, cleanup, within } from '@testing-library/react';
import AdminOverviewClient from './AdminOverviewClient';

jest.mock('@/lib/clientApi', () => ({
  apiFetch: jest.fn(async () => ({ ok: true, json: async () => ({ counts: { PENDING: 0 } }) })),
}));

const stats = {
  totalBookings: 5,
  confirmedBookings: 2,
  pendingBookings: 1,
  totalPlayers: 3,
  grossBookingValue: 1000,
  commission: 200,
  commissionPercent: 20,
  totalTurfs: 4,
  activeVenues: 1,
  registeredPlayers: 0,
  fillRate: 0,
  pendingVendors: 0,
  trend: [],
  breakdown: {
    total: 0,
    solo: { count: 0, pct: 0 },
    team: { count: 0, pct: 0 },
    group: { count: 0, pct: 0 },
    offline: { count: 0, pct: 0 },
  },
  topVenues: [],
  recentBookings: [],
};

afterEach(cleanup);

describe('AdminOverviewClient booking KPIs', () => {
  it('shows confirmed, pending and total bookings as filtered links', () => {
    render(<AdminOverviewClient stats={stats} />);

    const cases = [
      ['Confirmed Bookings', '2', '/admin/bookings?status=CONFIRMED'],
      ['Pending Bookings', '1', '/admin/bookings?status=PENDING'],
      ['Total Bookings', '5', '/admin/bookings'],
      ['Total Players', '3', '/admin/users'],
    ];

    cases.forEach(([label, value, href]) => {
      const card = screen.getByRole('link', { name: new RegExp(label, 'i') });
      expect(card).toHaveAttribute('href', href);
      expect(within(card).getByText(value)).toBeInTheDocument();
    });
  });
});
