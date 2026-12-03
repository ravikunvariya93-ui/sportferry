import {
  COUNTRY_CODES, DEFAULT_COUNTRY_CODE, countryForCode, isValidPhoneFor,
  normalizePhone, parsePhone,
} from '@/lib/phone';

describe('parsePhone', () => {
  it('defaults legacy national numbers to India', () => {
    expect(parsePhone('9876543210')).toEqual({ code: '+91', national: '9876543210' });
    expect(parsePhone('098765-43210')).toEqual({ code: '+91', national: '9876543210' });
    expect(parsePhone('+91 98765 43210')).toEqual({ code: '+91', national: '9876543210' });
  });

  it('reads an explicit dial code and strips formatting', () => {
    expect(parsePhone('+1 (415) 555-2671')).toEqual({ code: '+1', national: '4155552671' });
    expect(parsePhone('+971 50 123 4567')).toEqual({ code: '+971', national: '501234567' });
  });

  it('uses the supplied fallback code for national digits', () => {
    expect(parsePhone('4155552671', '+1')).toEqual({ code: '+1', national: '4155552671' });
  });
});

describe('normalizePhone', () => {
  it('produces a dial-code-prefixed string', () => {
    expect(normalizePhone('9876543210')).toBe('+919876543210');
    expect(normalizePhone('+44 7700 900123')).toBe('+447700900123');
    expect(normalizePhone('')).toBe('');
  });
});

describe('country rules', () => {
  it('starts with India and contains unique codes', () => {
    expect(COUNTRY_CODES[0].code).toBe(DEFAULT_COUNTRY_CODE);
    expect(new Set(COUNTRY_CODES.map(c => c.code)).size).toBe(COUNTRY_CODES.length);
    expect(countryForCode('+91').label).toBe('India +91');
    expect(countryForCode('+999')).toBeNull();
  });

  it('keeps the India leading-digit rule and checks other lengths', () => {
    expect(isValidPhoneFor('+91', '9876543210')).toBe(true);
    expect(isValidPhoneFor('+91', '5876543210')).toBe(false);
    expect(isValidPhoneFor('+1', '4155552671')).toBe(true);
    expect(isValidPhoneFor('+1', '415555')).toBe(false);
    expect(isValidPhoneFor('+999', '4155552671')).toBe(false);
  });
});
