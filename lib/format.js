/** Display helpers shared by client components and API messages. */
import { formatBookingDate } from './ist';

/** Title-case a short uppercase label (e.g. "SOLO" → "Solo"). */
export function titleCase(value) {
  const text = String(value ?? '').toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

/** First letter of a display name, uppercased — for avatar circles. */
export function initialsOf(name, fallback = 'U') {
  const first = String(name ?? '').trim().charAt(0);
  return first ? first.toUpperCase() : fallback;
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

export function formatINR(value) {
  return `₹${formatNumber(value)}`;
}

export function formatDayMonth(value) {
  return formatBookingDate(value);
}

export function formatMonthYear(value) {
  return formatBookingDate(value);
}
