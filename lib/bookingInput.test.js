import {
  normalizeClassification,
  normalizePlayersCount,
  classificationLimitError,
  bookingDateFor,
  bookingSelectionFromParams,
} from './bookingInput';

describe('booking input helpers', () => {
  it('normalises classification and player count', () => {
    expect(normalizeClassification('TEAM')).toBe('TEAM');
    expect(normalizeClassification('NOPE')).toBe('SOLO');
    expect(normalizePlayersCount('4')).toBe(4);
    expect(normalizePlayersCount('x')).toBe(1);
  });

  it('shares classification limits across both booking paths', () => {
    expect(classificationLimitError('SOLO', 2)).toBeNull();
    expect(classificationLimitError('TEAM', 3)).toContain('4-6');
    for (const n of [4, 5, 6]) expect(classificationLimitError('TEAM', n)).toBeNull();
    expect(classificationLimitError('TEAM', 7)).toContain('4-6');
    expect(classificationLimitError('GROUP', 6)).toContain('12');
    expect(classificationLimitError('NOPE', 1)).toBe('Invalid classification.');
  });

  it('stores booking dates as UTC midnight for the IST day', () => {
    expect(bookingDateFor('2026-11-24').toISOString()).toBe('2026-11-24T00:00:00.000Z');
  });

  it('restores valid share-link selections and rejects invalid ones', () => {
    expect(bookingSelectionFromParams({ type: 'TEAM', players: '5' })).toEqual({ classification: 'TEAM', playersCount: 5 });
    expect(bookingSelectionFromParams({ type: 'team', players: '2' })).toEqual({ classification: 'TEAM', playersCount: 4 });
    expect(bookingSelectionFromParams({ type: 'GROUP', players: '12' })).toEqual({ classification: 'GROUP', playersCount: 12 });
    expect(bookingSelectionFromParams({ type: 'NOPE', players: '9' })).toEqual({ classification: 'SOLO', playersCount: 1 });
  });
});
