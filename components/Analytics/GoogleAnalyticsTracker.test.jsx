import React from 'react';
import { render } from '@testing-library/react';
import GoogleAnalyticsTracker from './GoogleAnalyticsTracker';

let mockPathname = '/';

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

jest.mock('@next/third-parties/google', () => ({
  GoogleAnalytics: ({ gaId }) => <div data-testid="ga-init" data-ga-id={gaId} />,
  sendGAEvent: (...args) => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(args);
  },
}));

beforeEach(() => {
  window.dataLayer = [];
  mockPathname = '/';
});

describe('GoogleAnalyticsTracker', () => {
  test('initializes GA with the configured measurement ID', () => {
    const { getByTestId } = render(<GoogleAnalyticsTracker gaId="G-TEST123" />);
    expect(getByTestId('ga-init')).toHaveAttribute('data-ga-id', 'G-TEST123');
    expect(window.dataLayer).toEqual([]);
  });

  test('sends a page_view only when the App Router pathname changes', () => {
    const { rerender } = render(<GoogleAnalyticsTracker gaId="G-TEST123" />);
    expect(window.dataLayer).toEqual([]);

    mockPathname = '/explore';
    rerender(<GoogleAnalyticsTracker gaId="G-TEST123" />);

    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0][0]).toBe('event');
    expect(window.dataLayer[0][1]).toBe('page_view');
    expect(window.dataLayer[0][2]).toMatchObject({
      page_path: '/explore',
      page_location: window.location.href,
      send_to: 'G-TEST123',
    });
  });
});
