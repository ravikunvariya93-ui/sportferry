import PlatformSettings from '@/models/PlatformSettings';

const DEFAULTS = {
  rules: { teamMatch: true, autoConfirm: true, groupNeedsEmpty: true, noDoubleBooking: true },
  general: { supportEmail: 'support@sportferry.com', supportPhone: '+91 98765 43210', address: 'Mumbai, Maharashtra, India' },
  automation: { payouts: false, refunds: false, notifications: true },
};

/** The single platform-settings document, falling back to schema defaults. */
export async function loadPlatformSettings() {
  const doc = await PlatformSettings.findOne({}).lean();
  return {
    rules: { ...DEFAULTS.rules, ...(doc?.rules || {}) },
    general: { ...DEFAULTS.general, ...(doc?.general || {}) },
    automation: { ...DEFAULTS.automation, ...(doc?.automation || {}) },
  };
}

/** True unless an admin has explicitly switched auto-confirm off. */
export async function autoConfirmEnabled() {
  const settings = await loadPlatformSettings();
  return settings.rules.autoConfirm !== false;
}
