import React from 'react';
import { render, screen, cleanup, within } from '@testing-library/react';
import VendorOverview from './VendorOverview';

const kpis = {
  totalBookings: 5,
  confirmedBookings: 2,
  pendingBookings: 1,
  players: 3,
  occupancy: 0,
};
const earnings = { net: 100, commissionPercent: 20 };

afterEach(cleanup);

describe('VendorOverview booking KPIs', () => {
  it('shows confirmed, pending and total bookings as filtered links', () => {
    render(<VendorOverview kpis={kpis} earnings={earnings} />);

    const cases = [
      ['Confirmed Bookings', '2', '/vendor/bookings?status=CONFIRMED'],
      ['Pending Bookings', '1', '/vendor/bookings?status=PENDING'],
      ['Total Bookings', '5', '/vendor/bookings'],
    ];

    cases.forEach(([label, value, href]) => {
      const card = screen.getByRole('link', { name: new RegExp(label, 'i') });
      expect(card).toHaveAttribute('href', href);
      expect(within(card).getByText(value)).toBeInTheDocument();
    });
  });
});
