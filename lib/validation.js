/** Shared input-validation helpers. */

import { isValidPhone as isValidPhoneWithCode } from './phone';

/** Escape a user string so it can be used safely inside a RegExp. */
export function escapeRegex(str) {
  return String(str ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const PASSWORD_MIN = 8;
export const NAME_MAX = 80;

export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

export function isValidUsername(value) {
  return typeof value === 'string' && USERNAME_RE.test(value);
}

export function isValidPassword(value) {
  return typeof value === 'string' && value.length >= PASSWORD_MIN;
}

/** Optional phone field: empty is valid; digits are checked against the dial code. */
export { isValidPhone } from './phone';

/** Same phone rule, but the number is mandatory (Google sign-up). */
export function isValidRequiredPhone(value) {
  const raw = String(value ?? '').trim();
  return Boolean(raw) && isValidPhoneWithCode(raw);
}
