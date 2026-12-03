/**
 * Vendor/venue review statuses an admin may set, and the audit action each
 * transition maps to. Pure — no DB.
 */
export const REVIEW_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED'];

/**
 * Name the admin action for a status transition.
 * @param {string} from current onboardingStatus
 * @param {string} to requested onboardingStatus
 * @returns {string} audit action name
 */
export function venueReviewAction(from, to) {
  if (to === 'ACTIVE') return from === 'SUSPENDED' ? 'venue.reactivate' : 'venue.approve';
  if (to === 'REJECTED') return 'venue.reject';
  if (to === 'SUSPENDED') return 'venue.suspend';
  return 'venue.status';
}
