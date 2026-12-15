import React from 'react';
import { render, screen } from '@testing-library/react';
import TonightsGames from './TonightsGames';
import { CITY_KEY, USER_COORDS_KEY } from '@/lib/location';

jest.mock('@/lib/ist', () => {
  const actual = jest.requireActual('@/lib/ist');
  const hoursAway = { '18:00': 2, '20:00': 1, '21:00': 25 };
  const minutesAway = { '18:00': 120, '20:00': 45 };
  return {
    ...actual,
    minutesUntilSlot: (date, startTime) => minutesAway[startTime] || 45,
    slotStartInstant: (date, startTime) => new Date(Date.now() + (hoursAway[startTime] || 1) * 60 * 60 * 1000),
  };
});

const venue = (id, name, city) => ({
  id, name, city, area: 'Somewhere', images: [], pricePerHour: 1000, rating: 4.5, numberOfTurfs: 3, turfSize: '80 × 40 ft',
});
const game = (joined, turfPlayers = [joined, 0, 0], startTime = '20:00', endTime = '21:00', join = null) => [{
  startTime, endTime, joined,
  maxPlayers: turfPlayers.length * 12,
  spotsLeft: turfPlayers.length * 12 - joined,
  turfPlayers,
  join,
}];

const cardOrder = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);

beforeEach(() => {
  localStorage.clear();
});

describe('TonightsGames: nearby-first ordering', () => {
  const venues = [
    venue('a', 'Ahmedabad Turf', 'Ahmedabad'),
    venue('b', 'Bhavnagar Turf', 'Bhavnagar'),
  ];
  // Ahmedabad has more players (would normally rank first).
  const venueGames = { a: game(10), b: game(1, [1, 0, 0]) };

  test('a venue in the browsing city outranks a fuller game elsewhere', () => {
    localStorage.setItem(CITY_KEY, 'Bhavnagar');
    render(<TonightsGames venues={venues} venueGames={venueGames} date="2026-01-01" />);
    expect(cardOrder()).toEqual(['Bhavnagar Turf', 'Ahmedabad Turf']);
  });

  test('with no browsing city, fuller games come first', () => {
    render(<TonightsGames venues={venues} venueGames={venueGames} date="2026-01-01" />);
    expect(cardOrder()).toEqual(['Ahmedabad Turf', 'Bhavnagar Turf']);
  });

  test('shows starts-in and the per-player hourly price', async () => {
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: game(4) }} date="2026-01-01" />);
    expect(await screen.findByText('Starts in 45 min')).toBeInTheDocument();
    expect(screen.getByText('/player/hour')).toBeInTheDocument();
    expect(screen.getByText('₹167')).toBeInTheDocument();
  });

  test('shows the turf size on the card', () => {
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: game(4) }} date="2026-01-01" />);
    expect(screen.getByText('80 × 40 ft')).toBeInTheDocument();
  });

  test('hides a venue whose only slot is fully booked by two equal teams', () => {
    const full = { ...game(8, [8])[0], bookable: false };
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: [full] }} date="2026-01-01" />);
    expect(screen.queryByRole('heading', { name: 'Ahmedabad Turf' })).not.toBeInTheDocument();
    expect(screen.getByText('No games near you yet')).toBeInTheDocument();
  });

  test('shows the still-joinable slot when another slot is full', () => {
    const full = { ...game(8, [8])[0], bookable: false };
    const open = { ...game(0, [0], '18:00', '19:00')[0], bookable: true };
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: [full, open] }} date="2026-01-01" />);
    expect(screen.getByText('06:00 PM – 07:00 PM')).toBeInTheDocument();
    expect(screen.queryByText('08:00 PM – 09:00 PM')).not.toBeInTheDocument();
  });

  test('links a partial match to the booking that can join it', () => {
    const partial = game(4, [4, 0, 0], '20:00', '21:00', { classification: 'TEAM', playersCount: 4, side: 2 });
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: partial }} date="2026-01-01" />);
    const card = screen.getByRole('link', { name: /Ahmedabad Turf/ });
    expect(card.getAttribute('href')).toContain('type=TEAM&players=4&team=2');
  });

  test('shows availability for the most booked turf only', () => {
    render(
      <TonightsGames
        venues={[venue('a', 'Two Turf Turf', 'Ahmedabad')]}
        venueGames={{ a: game(20, [8, 12]) }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText('0/12')).toBeInTheDocument();
    expect(screen.queryByText('4/12')).not.toBeInTheDocument();
  });

  test('shows raw vacancy without assuming a solo joiner', () => {
    render(
      <TonightsGames
        venues={[venue('a', 'Three Turf Turf', 'Ahmedabad')]}
        venueGames={{ a: game(4, [4, 0, 0]) }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText('8/12')).toBeInTheDocument();
  });

  test('orders by the most booked turf rather than total players', () => {
    render(
      <TonightsGames
        venues={[venues[0], venues[1]]}
        venueGames={{ a: game(12, [6, 6, 0]), b: game(8, [8, 0, 0]) }}
        date="2026-01-01"
      />
    );
    expect(cardOrder()).toEqual(['Bhavnagar Turf', 'Ahmedabad Turf']);
  });

  test('excludes games starting after the next 24 hours', () => {
    render(
      <TonightsGames
        venues={[venues[0]]}
        venueGames={{ a: [...game(4, [4, 0, 0]), ...game(10, [10, 0, 0], '21:00')] }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText('8/12')).toBeInTheDocument();
    expect(screen.queryByText('2/12')).not.toBeInTheDocument();
  });

  test('shows zero-player games after booked games', () => {
    localStorage.setItem(CITY_KEY, 'Ahmedabad');
    render(
      <TonightsGames
        venues={[venues[0], venues[1]]}
        venueGames={{ a: game(0), b: game(1, [1, 0, 0]) }}
        date="2026-01-01"
      />
    );
    expect(cardOrder()).toEqual(['Bhavnagar Turf', 'Ahmedabad Turf']);
    expect(screen.getAllByText('12/12').length).toBeGreaterThan(0);
  });

  test('shows starts-in and time for a zero-player game', () => {
    render(<TonightsGames venues={[venues[0]]} venueGames={{ a: game(0) }} date="2026-01-01" />);
    expect(screen.getByText('Starts in 45 min')).toBeInTheDocument();
    expect(screen.getByText('08:00 PM – 09:00 PM')).toBeInTheDocument();
  });

  test('starts-in and time label come from the booked slot', () => {
    render(
      <TonightsGames
        venues={[venues[0]]}
        venueGames={{ a: [...game(4, [4, 0, 0]), ...game(8, [8, 0, 0], '18:00', '19:00')] }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText('Starts in 2 hours')).toBeInTheDocument();
    expect(screen.getByText('06:00 PM – 07:00 PM')).toBeInTheDocument();
    expect(screen.queryByText('Starts in 45 min')).not.toBeInTheDocument();
  });

  test('shows an approximate distance when the venue has no pin', () => {
    localStorage.setItem(USER_COORDS_KEY, JSON.stringify({ lat: 21.5, lng: 72.14 }));
    render(
      <TonightsGames
        venues={[venue('b', 'Bhavnagar Turf', 'Bhavnagar')]}
        venueGames={{ b: game(4) }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText(/^· ~\d+ m away$/)).toBeInTheDocument();
  });

  test('uses the exact venue pin when available', () => {
    localStorage.setItem(USER_COORDS_KEY, JSON.stringify({ lat: 21.5, lng: 72.14 }));
    render(
      <TonightsGames
        venues={[{ ...venue('b', 'Bhavnagar Turf', 'Bhavnagar'), location: { lat: 21.6, lng: 72.14 } }]}
        venueGames={{ b: game(4) }}
        date="2026-01-01"
      />
    );
    expect(screen.getByText(/^· \d+(\.\d)? km away$/)).toBeInTheDocument();
  });
});
