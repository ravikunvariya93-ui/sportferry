/** Display helpers shared by client components and API messages. */
import { formatBookingDate } from './ist';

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
