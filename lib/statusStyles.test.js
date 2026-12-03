import { statusStyle, STATUS_STYLES, statusTone, adminBadgeClass } from './statusStyles';

describe('statusStyle', () => {
  it('uses shared colours for known statuses', () => {
    expect(statusStyle('CONFIRMED')).toMatchObject({ color: '#16a34a', label: 'Confirmed' });
    expect(statusStyle('PENDING').color).toBe('#d97706');
    expect(statusStyle('CANCELLED').color).toBe('#dc2626');
  });

  it('falls back safely and applies overrides', () => {
    expect(statusStyle('CUSTOM').label).toBe('CUSTOM');
    expect(statusStyle('PENDING', { label: 'In review', color: '#123456' })).toMatchObject({ label: 'In review', color: '#123456' });
    expect(Object.keys(STATUS_STYLES).length).toBeGreaterThan(8);
  });
});

describe('adminBadgeClass', () => {
  const styles = {
    badgeConfirmed: 'ok', badgePending: 'wait', badgeCancelled: 'bad',
    badgeUser: 'muted', badgePaymentPending: 'pay',
  };

  it('groups statuses into one of the four admin badge tones', () => {
    expect(adminBadgeClass('CONFIRMED', styles)).toBe('ok');
    expect(adminBadgeClass('COMPLETED', styles)).toBe('ok');
    expect(adminBadgeClass('PROCESSING', styles)).toBe('wait');
    expect(adminBadgeClass('REJECTED', styles)).toBe('bad');
    expect(adminBadgeClass('CLOSED', styles)).toBe('muted');
  });

  it('keeps the distinct payment-pending badge', () => {
    expect(adminBadgeClass('PAYMENT_PENDING', styles)).toBe('pay');
    expect(adminBadgeClass('PAYMENT_PENDING', { ...styles, badgePaymentPending: undefined })).toBe('wait');
  });

  it('falls back to the neutral badge for unknown statuses', () => {
    expect(statusTone('MYSTERY')).toBe('muted');
    expect(adminBadgeClass('MYSTERY', styles)).toBe('muted');
  });
});
