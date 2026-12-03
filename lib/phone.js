/**
 * Self-service phone numbers are stored as one normalized string:
 * `+<dialCode><nationalDigits>` (for example `+919876543210`).
 * Existing 10-digit Indian numbers are parsed with the India default.
 */

export const DEFAULT_COUNTRY_CODE = '+91';

export const COUNTRY_CODES = [
  { code: '+91', label: 'India +91', placeholder: '98765 43210', lengths: [10], starts: [6, 7, 8, 9] },
  { code: '+1', label: 'US/CA +1', placeholder: '415 555 2671', lengths: [10] },
  { code: '+44', label: 'UK +44', placeholder: '7700 900123', lengths: [10, 11] },
  { code: '+61', label: 'Australia +61', placeholder: '412 345 678', lengths: [9] },
  { code: '+971', label: 'UAE +971', placeholder: '50 123 4567', lengths: [9] },
  { code: '+65', label: 'Singapore +65', placeholder: '8123 4567', lengths: [8] },
  { code: '+60', label: 'Malaysia +60', placeholder: '12 345 6789', lengths: [9, 10] },
  { code: '+966', label: 'Saudi +966', placeholder: '50 123 4567', lengths: [9] },
  { code: '+974', label: 'Qatar +974', placeholder: '3123 4567', lengths: [8] },
  { code: '+880', label: 'Bangladesh +880', placeholder: '1712 345678', lengths: [10] },
  { code: '+977', label: 'Nepal +977', placeholder: '9841 234567', lengths: [10] },
  { code: '+94', label: 'Sri Lanka +94', placeholder: '71 234 5678', lengths: [9, 10] },
];

const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');

export function countryForCode(code) {
  return COUNTRY_CODES.find(c => c.code === code) || null;
}

/** Split a stored phone into the dial code and national digits for an input pair. */
export function parsePhone(value, fallbackCode = DEFAULT_COUNTRY_CODE) {
  const raw = String(value ?? '').trim();
  if (!raw) return { code: fallbackCode, national: '' };

  let code = fallbackCode;
  let rest = raw;
  const explicit = raw.match(/^\+(\d+)/);
  if (explicit) {
    const dial = `+${explicit[1]}`;
    const match = COUNTRY_CODES
      .filter(c => dial.startsWith(c.code))
      .sort((a, b) => b.code.length - a.code.length)[0];
    code = match?.code || dial;
    rest = raw.slice(code.length);
  }

  let national = digitsOf(rest);
  if (code === '+91' && national.startsWith('0')) national = national.slice(1);
  return { code, national };
}

/** `+91 98765 43210` → `+919876543210`; national-only values use India. */
export function normalizePhone(value, fallbackCode = DEFAULT_COUNTRY_CODE) {
  const { code, national } = parsePhone(value, fallbackCode);
  return national ? `${code}${national}` : '';
}

/** Optional-field validation: empty is valid; a selected code must have valid digits. */
export function isValidPhoneFor(code, national) {
  const country = countryForCode(code);
  if (!country) return false;
  const digits = digitsOf(national);
  if (!digits) return true;
  if (!country.lengths.includes(digits.length)) return false;
  if (country.starts && !country.starts.includes(Number(digits[0]))) return false;
  return true;
}

export function isValidPhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return true;
  if (!digitsOf(raw)) return false;
  const { code, national } = parsePhone(raw);
  return isValidPhoneFor(code, national);
}
