import { formatNumber, formatINR, formatDayMonth, formatMonthYear, initialsOf, titleCase } from './format';

describe('display formatting', () => {
  test('formats numbers with Indian digit grouping', () => {
    expect(formatNumber(1234567)).toBe('12,34,567');
    expect(formatNumber(null)).toBe('0');
  });

  test('prefixes rupee amounts without breaking grouping', () => {
    expect(formatINR(25000)).toBe('₹25,000');
    expect(formatINR(undefined)).toBe('₹0');
  });

  test('derives an uppercased avatar initial, with a fallback', () => {
    expect(initialsOf('rahul')).toBe('R');
    expect(initialsOf('  amit shah')).toBe('A');
    expect(initialsOf('')).toBe('U');
    expect(initialsOf(null)).toBe('U');
    expect(initialsOf(undefined, '?')).toBe('?');
  });

  test('title-cases uppercase labels', () => {
    expect(titleCase('SOLO')).toBe('Solo');
    expect(titleCase('TEAM')).toBe('Team');
    expect(titleCase('')).toBe('');
    expect(titleCase(undefined)).toBe('');
  });

  test('formats dates in the canonical IST DD-MM-YYYY form', () => {
    expect(formatDayMonth('2026-11-24T00:00:00Z')).toBe('24-11-2026');
    expect(formatMonthYear('2026-11-24T00:00:00Z')).toBe('24-11-2026');
    expect(formatDayMonth('2026-11-24T18:30:00Z')).toBe('25-11-2026');
    expect(formatDayMonth(null)).toBe('');
    expect(formatMonthYear(null)).toBe('');
  });
});
