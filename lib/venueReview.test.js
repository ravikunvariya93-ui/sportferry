import { REVIEW_STATUSES, venueReviewAction } from '@/lib/venueReview';

describe('venueReviewAction', () => {
  it('distinguishes approval from reactivation', () => {
    expect(venueReviewAction('PENDING', 'ACTIVE')).toBe('venue.approve');
    expect(venueReviewAction('REJECTED', 'ACTIVE')).toBe('venue.approve');
    expect(venueReviewAction('SUSPENDED', 'ACTIVE')).toBe('venue.reactivate');
  });

  it('names rejection and suspension', () => {
    expect(venueReviewAction('PENDING', 'REJECTED')).toBe('venue.reject');
    expect(venueReviewAction('ACTIVE', 'SUSPENDED')).toBe('venue.suspend');
  });

  it('falls back for any other combination', () => {
    expect(venueReviewAction('ACTIVE', 'PENDING')).toBe('venue.status');
    expect(venueReviewAction('DRAFT', 'PENDING')).toBe('venue.status');
  });

  it('only allows the four review statuses an admin can set', () => {
    expect(REVIEW_STATUSES).toEqual(['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED']);
  });
});
