import {
  PLAYERS_PER_SIDE,
  turfCountOf,
  slotCapacityFor,
  allocateBooking,
  existingFromSlotStats,
  expandSeatRoster,
  openSeatsFor,
  openSeatsForTurf,
  slotHasAvailability,
  joiningBookingFor,
  turfTabsForSlot,
} from '@/lib/capacity';

describe('capacity math', () => {
  it('is 6 per side / 12 per turf, scaled by turf count', () => {
    expect(PLAYERS_PER_SIDE).toBe(6);
    expect(slotCapacityFor(1)).toBe(12);
    expect(slotCapacityFor(3)).toBe(36);
  });

  it('coerces turf count safely', () => {
    expect(turfCountOf(0)).toBe(1);
    expect(turfCountOf(undefined)).toBe(1);
    expect(turfCountOf('bad')).toBe(1);
  });
});

describe('allocateBooking (one match per turf)', () => {
  const base = { existingBookings: [], playersCount: 4, classification: 'TEAM', turfCount: 1 };

  it('places a team on turf 1, side 1 when empty', () => {
    expect(allocateBooking(base)).toEqual({ turf: 1, assignedSide: 1 });
  });

  it('fills side 2 of the same turf before opening the next turf', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 6, classification: 'TEAM' }];
    expect(allocateBooking({ ...base, existingBookings, playersCount: 6 })).toEqual({ turf: 1, assignedSide: 2 });
  });

  it('does not let a smaller team face a bigger team — sizes must match', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 6, classification: 'TEAM' }];
    expect(allocateBooking({ ...base, existingBookings })).toEqual({ error: 'capacity-full' });
  });

  it('opens turf 2 once turf 1 is full on both sides', () => {
    const existingBookings = [
      { turf: 1, teamSide: 1, playersCount: 6, classification: 'TEAM' },
      { turf: 1, teamSide: 2, playersCount: 6, classification: 'TEAM' },
    ];
    expect(allocateBooking({ ...base, existingBookings, turfCount: 2 })).toEqual({ turf: 2, assignedSide: 1 });
  });

  it('reports capacity-full when every turf is full', () => {
    const existingBookings = [
      { turf: 1, teamSide: 1, playersCount: 6, classification: 'TEAM' },
      { turf: 1, teamSide: 2, playersCount: 6, classification: 'TEAM' },
    ];
    expect(allocateBooking({ ...base, existingBookings, turfCount: 1 })).toEqual({ error: 'capacity-full' });
  });

  it('a group match takes a whole empty turf', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 2, classification: 'SOLO' }];
    expect(allocateBooking({ ...base, classification: 'GROUP', playersCount: 12, existingBookings, turfCount: 2 }))
      .toEqual({ turf: 2, assignedSide: 1 });
    expect(allocateBooking({ ...base, classification: 'GROUP', playersCount: 12, existingBookings, turfCount: 1 }))
      .toEqual({ error: 'group-needs-empty' });
  });

  it('never places anyone on a turf already taken by a GROUP booking', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 12, classification: 'GROUP' }];
    expect(allocateBooking({ ...base, classification: 'SOLO', playersCount: 1, existingBookings, turfCount: 2 }))
      .toEqual({ turf: 2, assignedSide: 1 });
    expect(allocateBooking({ ...base, classification: 'SOLO', playersCount: 1, existingBookings, turfCount: 1 }))
      .toEqual({ error: 'capacity-full' });
  });

  it('keeps a solo on the side that already has a solo (same turf)', () => {
    const existingBookings = [{ turf: 1, teamSide: 2, playersCount: 1, classification: 'SOLO' }];
    expect(allocateBooking({ ...base, classification: 'SOLO', playersCount: 1, existingBookings }))
      .toEqual({ turf: 1, assignedSide: 2 });
  });

  it('treats a booking without a turf as turf 1', () => {
    const existingBookings = [
      { teamSide: 1, playersCount: 6, classification: 'TEAM' }, // legacy: no turf
      { teamSide: 2, playersCount: 6, classification: 'TEAM' },
    ];
    expect(allocateBooking({ ...base, existingBookings, turfCount: 2 })).toEqual({ turf: 2, assignedSide: 1 });
  });
});

describe('allocateBooking (team matches)', () => {
  const team = (turf, teamSide, playersCount) => ({ turf, teamSide, playersCount, classification: 'TEAM' });

  it('sends the opposing team onto the opposite side of the same turf', () => {
    const existingBookings = [team(1, 1, 4)];
    expect(allocateBooking({ existingBookings, playersCount: 4, classification: 'TEAM', turfCount: 1 }))
      .toEqual({ turf: 1, assignedSide: 2 });
  });

  it('matches a 4-player team against a 4-player team', () => {
    const existingBookings = [team(1, 1, 4)];
    expect(allocateBooking({ existingBookings, playersCount: 4, classification: 'TEAM', turfCount: 1 }))
      .toEqual({ turf: 1, assignedSide: 2 });
  });

  it('matches a 6-player team against a 6-player team', () => {
    const existingBookings = [team(1, 1, 6)];
    expect(allocateBooking({ existingBookings, playersCount: 6, classification: 'TEAM', turfCount: 1 }))
      .toEqual({ turf: 1, assignedSide: 2 });
  });

  it('opens another turf when the opponent size does not match', () => {
    const existingBookings = [team(1, 1, 4)];
    expect(allocateBooking({ existingBookings, playersCount: 5, classification: 'TEAM', turfCount: 2 }))
      .toEqual({ turf: 2, assignedSide: 1 });
  });

  it('opens another turf for a third team', () => {
    const existingBookings = [team(1, 1, 4), team(1, 2, 4)];
    expect(allocateBooking({ existingBookings, playersCount: 4, classification: 'TEAM', turfCount: 2 }))
      .toEqual({ turf: 2, assignedSide: 1 });
  });

  it('does not let a team of another size face a booked team on a single-turf venue', () => {
    const existingBookings = [team(1, 1, 4)];
    expect(allocateBooking({ existingBookings, playersCount: 5, classification: 'TEAM', turfCount: 1 }))
      .toEqual({ error: 'capacity-full' });
  });

  it('keeps a team off a side that already holds individuals', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 2, classification: 'SOLO' }];
    expect(allocateBooking({ existingBookings, playersCount: 4, classification: 'TEAM', turfCount: 1 }))
      .toEqual({ turf: 1, assignedSide: 2 });
  });

  it('closes the team side to individuals and reserves the opposite side', () => {
    const existingBookings = [team(1, 1, 4)];
    // Side 1 belongs to the team, side 2 is reserved for the opposing 4-player
    // team — an individual has to go to another turf.
    expect(allocateBooking({
      existingBookings, playersCount: 1, classification: 'SOLO', turfCount: 2,
    })).toEqual({ turf: 2, assignedSide: 1 });
  });

  it('lets individuals keep joining the side that already holds them', () => {
    const existingBookings = [{ turf: 1, teamSide: 1, playersCount: 2, classification: 'SOLO' }];
    expect(allocateBooking({
      existingBookings, playersCount: 1, classification: 'SOLO', turfCount: 1,
    })).toEqual({ turf: 1, assignedSide: 1 });
  });

  it('honours a preferred side when it is legal', () => {
    expect(allocateBooking({
      existingBookings: [], playersCount: 1, classification: 'SOLO', turfCount: 1, preferredSide: 2,
    })).toEqual({ turf: 1, assignedSide: 2 });
  });

  it('ignores a preferred side that a team already owns', () => {
    const existingBookings = [team(1, 1, 4)];
    expect(allocateBooking({
      existingBookings, playersCount: 4, classification: 'TEAM', turfCount: 1, preferredSide: 1,
    })).toEqual({ turf: 1, assignedSide: 2 });
  });
});

describe('openSeatsFor', () => {
  const b = (turf, teamSide, playersCount, classification = 'SOLO') =>
    ({ turf, teamSide, playersCount, classification });

  it('counts every seat when the slot is empty', () => {
    expect(openSeatsFor({ bookings: [], turfCount: 1 })).toBe(12);
    expect(openSeatsFor({ bookings: [], turfCount: 3 })).toBe(36);
  });

  it('does not count the seats a team owns', () => {
    // A team of 6 owns side 1; the opposite side is reserved for the
    // opposing team — an individual can take neither.
    expect(openSeatsFor({ bookings: [b(1, 1, 6, 'TEAM')], turfCount: 1 })).toBe(0);
  });

  it('counts the free seats of the side next to individuals', () => {
    expect(openSeatsFor({ bookings: [b(1, 1, 2)], turfCount: 1 })).toBe(10);
  });

  it('counts other turfs even when one is taken by a team', () => {
    expect(openSeatsFor({ bookings: [b(1, 1, 6, 'TEAM')], turfCount: 2 })).toBe(12);
  });

  it('counts no seats on a turf taken by a GROUP booking', () => {
    expect(openSeatsFor({ bookings: [b(1, 1, 12, 'GROUP')], turfCount: 1 })).toBe(0);
    expect(openSeatsFor({ bookings: [b(1, 1, 12, 'GROUP')], turfCount: 2 })).toBe(12);
  });
});

describe('openSeatsForTurf', () => {
  const b = (turf, teamSide, playersCount, classification = 'SOLO') =>
    ({ turf, teamSide, playersCount, classification });

  it('reports availability for one turf only', () => {
    const bookings = [b(1, 1, 4), b(2, 1, 6, 'TEAM')];
    expect(openSeatsForTurf({ bookings, turf: 1 })).toBe(8);
    expect(openSeatsForTurf({ bookings, turf: 2 })).toBe(0);
    expect(openSeatsForTurf({ bookings, turf: 3 })).toBe(12);
  });
});

describe('turfTabsForSlot', () => {
  it('lists only data-bearing turfs plus the allocated fallback', () => {
    const turfs = [
      { turf: 2, total: 4 },
      { turf: 3, total: 0, blocked: true },
      { turf: 9, total: 6 },
    ];
    expect(turfTabsForSlot({ turfs, turfCount: 3, allocatedTurf: 1 })).toEqual([1, 2, 3]);
    expect(turfTabsForSlot({ turfs: [], turfCount: 3, allocatedTurf: 2 })).toEqual([2]);
    expect(turfTabsForSlot({ turfs: [{ turf: 2, total: 0 }], turfCount: 3, allocatedTurf: 1 })).toEqual([1]);
  });
});

describe('existingFromSlotStats', () => {
  it('rebuilds the per-booking list from availability stats', () => {
    const slotStat = {
      turfs: [
        {
          turf: 1,
          team1Slots: [{ count: 4, type: 'TEAM', playerNames: ['Ava', 'Ben', '', 'Dia'] }],
          team2Slots: [{ count: 1, type: 'SOLO' }],
        },
      ],
    };
    expect(existingFromSlotStats(slotStat)).toEqual([
      { playersCount: 4, classification: 'TEAM', teamSide: 1, turf: 1, playerNames: ['Ava', 'Ben', '', 'Dia'] },
      { playersCount: 1, classification: 'SOLO', teamSide: 2, turf: 1, playerNames: [] },
    ]);
  });

  it('returns nothing for an empty slot', () => {
    expect(existingFromSlotStats(undefined)).toEqual([]);
    expect(existingFromSlotStats({ turfs: [] })).toEqual([]);
  });
});

describe('expandSeatRoster', () => {
  it('gives each booked seat its own player name', () => {
    const seats = expandSeatRoster([{ count: 3, name: 'Ava Player', playerNames: ['Ava', '', 'Dia'] }]);
    expect(seats.map(s => s.seatName)).toEqual(['Ava', '', 'Dia']);
    expect(seats[2].name).toBe('Ava Player');
  });

  it('handles rosters without stored names', () => {
    expect(expandSeatRoster([{ count: 2, name: 'Booked' }]).map(s => s.seatName)).toEqual(['', '']);
    expect(expandSeatRoster()).toEqual([]);
  });
});

describe('blocked turfs', () => {
  const base = { existingBookings: [], playersCount: 1, classification: 'SOLO', turfCount: 2 };

  it('skips a blocked turf and uses the next one', () => {
    expect(allocateBooking({ ...base, blockedTurfs: new Set([1]) })).toEqual({ turf: 2, assignedSide: 1 });
  });

  it('accepts an array of blocked turfs', () => {
    expect(allocateBooking({ ...base, blockedTurfs: [1] })).toEqual({ turf: 2, assignedSide: 1 });
  });

  it('reports capacity-full when every turf is blocked', () => {
    expect(allocateBooking({ ...base, turfCount: 1, blockedTurfs: new Set([1]) }))
      .toEqual({ error: 'capacity-full' });
  });

  it('a group booking cannot take a blocked turf', () => {
    expect(allocateBooking({ ...base, classification: 'GROUP', playersCount: 12, turfCount: 2, blockedTurfs: new Set([1]) }))
      .toEqual({ turf: 2, assignedSide: 1 });
  });

  it('openSeatsFor ignores blocked turfs', () => {
    expect(openSeatsFor({ bookings: [], turfCount: 2 })).toBe(24);
    expect(openSeatsFor({ bookings: [], turfCount: 2, blockedTurfs: new Set([1]) })).toBe(12);
  });
});

describe('preferredTurf', () => {
  const group = { playersCount: 12, classification: 'GROUP', turfCount: 2 };

  it('uses the requested free turf instead of the first one', () => {
    expect(allocateBooking({ ...group, existingBookings: [], preferredTurf: 2 }))
      .toEqual({ turf: 2, assignedSide: 1 });
  });

  it('does not fall back when the requested turf is occupied', () => {
    const existingBookings = [{ turf: 2, teamSide: 1, playersCount: 12, classification: 'GROUP' }];
    expect(allocateBooking({ ...group, existingBookings, preferredTurf: 2 }))
      .toEqual({ error: 'turf-unavailable' });
  });

  it('does not fall back when the requested turf is blocked', () => {
    expect(allocateBooking({ ...group, existingBookings: [], preferredTurf: 2, blockedTurfs: new Set([2]) }))
      .toEqual({ error: 'turf-unavailable' });
  });

  it('rejects an out-of-range or malformed turf', () => {
    expect(allocateBooking({ ...group, existingBookings: [], preferredTurf: 3 }))
      .toEqual({ error: 'turf-unavailable' });
    expect(allocateBooking({ ...group, existingBookings: [], preferredTurf: 'two' }))
      .toEqual({ error: 'turf-unavailable' });
  });

  it('keeps auto-allocation when no turf is requested', () => {
    expect(allocateBooking({ ...group, existingBookings: [] })).toEqual({ turf: 1, assignedSide: 1 });
  });
});

describe('slotHasAvailability', () => {
  const team = (playersCount, teamSide) => ({ turf: 1, classification: 'TEAM', playersCount, teamSide });

  it('treats an empty slot as open', () => {
    expect(slotHasAvailability({ bookings: [], turfCount: 1 })).toBe(true);
  });

  it('treats a 4 vs 4 match as fully booked', () => {
    expect(slotHasAvailability({ bookings: [team(4, 1), team(4, 2)], turfCount: 1 })).toBe(false);
  });

  it('treats a 6 vs 6 match as fully booked', () => {
    expect(slotHasAvailability({ bookings: [team(6, 1), team(6, 2)], turfCount: 1 })).toBe(false);
  });

  it('keeps a single-sided team open for its opposite', () => {
    expect(slotHasAvailability({ bookings: [team(4, 1)], turfCount: 1 })).toBe(true);
  });

  it('uses another turf when one turf is full', () => {
    expect(slotHasAvailability({ bookings: [team(4, 1), team(4, 2)], turfCount: 2 })).toBe(true);
  });

  it('treats every blocked turf as unavailable', () => {
    expect(slotHasAvailability({ bookings: [], turfCount: 1, blockedTurfs: [1] })).toBe(false);
  });
});

describe('joiningBookingFor', () => {
  const team = (playersCount, teamSide) => ({ turf: 1, classification: 'TEAM', playersCount, teamSide });

  it('matches a waiting team with the same-size opposite team', () => {
    expect(joiningBookingFor({ bookings: [team(4, 1)], turfCount: 1 }))
      .toEqual({ classification: 'TEAM', playersCount: 4, side: 2, turf: 1 });
  });

  it('joins existing solo players on their side', () => {
    const bookings = [{ turf: 1, classification: 'SOLO', playersCount: 1, teamSide: 1 }];
    expect(joiningBookingFor({ bookings, turfCount: 1 }))
      .toMatchObject({ classification: 'SOLO', playersCount: 1, turf: 1 });
  });

  it('returns nothing for an empty or fully booked slot', () => {
    expect(joiningBookingFor({ bookings: [], turfCount: 1 })).toBeNull();
    expect(joiningBookingFor({ bookings: [team(4, 1), team(4, 2)], turfCount: 1 })).toBeNull();
  });
});
