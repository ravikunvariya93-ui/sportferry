import { escapeRegex, isValidUsername, isValidPassword, isValidPhone, isValidRequiredPhone, PASSWORD_MIN } from '@/lib/validation';

describe('escapeRegex', () => {
  it('escapes regex metacharacters', () => {
    expect(escapeRegex('a.b*c')).toBe('a\\.b\\*c');
    expect(escapeRegex('(x)[y]{z}')).toBe('\\(x\\)\\[y\\]\\{z\\}');
  });

  it('leaves plain text untouched', () => {
    expect(escapeRegex('Surat')).toBe('Surat');
  });

  it('handles null/undefined safely', () => {
    expect(escapeRegex(undefined)).toBe('');
    expect(escapeRegex(null)).toBe('');
  });

  it('neutralises a regex-injection attempt', () => {
    const evil = '.*';
    const re = new RegExp(escapeRegex(evil), 'i');
    expect(re.test('anything')).toBe(false);
    expect(re.test('.*')).toBe(true);
  });
});

describe('isValidUsername', () => {
  it('accepts 3-32 chars of letters, numbers, dot, underscore, hyphen', () => {
    expect(isValidUsername('abc')).toBe(true);
    expect(isValidUsername('user.name-1_2')).toBe(true);
  });

  it('rejects too-short, too-long and invalid-char usernames', () => {
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('a b')).toBe(false);
    expect(isValidUsername('a'.repeat(33))).toBe(false);
    expect(isValidUsername('bad@name')).toBe(false);
    expect(isValidUsername(undefined)).toBe(false);
  });
});

describe('isValidPassword', () => {
  it(`requires at least ${PASSWORD_MIN} characters`, () => {
    expect(isValidPassword('short')).toBe(false);
    expect(isValidPassword('longenough')).toBe(true);
    expect(isValidPassword(undefined)).toBe(false);
  });
});

describe('isValidPhone', () => {
  it('accepts Indian mobiles with common prefixes and separators', () => {
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('+91 98765 43210')).toBe(true);
    expect(isValidPhone('098765-43210')).toBe(true);
    expect(isValidPhone('')).toBe(true); // optional field
    expect(isValidPhone(undefined)).toBe(true);
  });

  it('rejects wrong length or a non-6-9 leading digit for India', () => {
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('5876543210')).toBe(false);
    expect(isValidPhone('98765432101')).toBe(false);
    expect(isValidPhone('not-a-phone')).toBe(false);
  });

  it('validates numbers for other selected country codes', () => {
    expect(isValidPhone('+1 415 555 2671')).toBe(true);
    expect(isValidPhone('+44 7700 900123')).toBe(true);
    expect(isValidPhone('+971 50 123 4567')).toBe(true);
    expect(isValidPhone('+1 123')).toBe(false);
    expect(isValidPhone('+971 12345')).toBe(false);
  });
});

describe('isValidRequiredPhone', () => {
  it('rejects an empty number that the optional helper accepts', () => {
    expect(isValidRequiredPhone('')).toBe(false);
    expect(isValidRequiredPhone('   ')).toBe(false);
    expect(isValidRequiredPhone(undefined)).toBe(false);
  });

  it('accepts the same valid numbers as isValidPhone', () => {
    expect(isValidRequiredPhone('9876543210')).toBe(true);
    expect(isValidRequiredPhone(' +91 98765 43210 ')).toBe(true);
    expect(isValidRequiredPhone('+1 415 555 2671')).toBe(true);
    expect(isValidRequiredPhone('12345')).toBe(false);
  });
});
