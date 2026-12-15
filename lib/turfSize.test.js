import { turfSizeLabel, turfSizeSummary } from './turfSize';

describe('turfSizeLabel', () => {
  test('abbreviates feet and metres', () => {
    expect(turfSizeLabel({ length: 80, width: 40, unit: 'Feet' })).toBe('80 × 40 ft');
    expect(turfSizeLabel({ length: 120, width: 80, unit: 'Metres' })).toBe('120 × 80 m');
  });

  test('returns nothing without both dimensions', () => {
    expect(turfSizeLabel(null)).toBe('');
    expect(turfSizeLabel({ length: 80, width: 0 })).toBe('');
    expect(turfSizeLabel({ length: 0, width: 40 })).toBe('');
  });

  test('falls back to feet for an unknown unit', () => {
    expect(turfSizeLabel({ length: 60, width: 30, unit: 'Yards' })).toBe('60 × 30 ft');
  });
});

describe('turfSizeSummary', () => {
  test('lists distinct sizes in turf order', () => {
    const turfs = [
      { size: { length: 80, width: 40, unit: 'Feet' } },
      { size: { length: 80, width: 40, unit: 'Feet' } },
      { size: { length: 120, width: 80, unit: 'Metres' } },
      { size: { length: 0, width: 0 } },
    ];
    expect(turfSizeSummary(turfs)).toBe('80 × 40 ft / 120 × 80 m');
  });

  test('handles venues without turf records', () => {
    expect(turfSizeSummary()).toBe('');
    expect(turfSizeSummary([])).toBe('');
  });
});
