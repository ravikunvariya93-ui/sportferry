'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { GoogleAnalytics, sendGAEvent } from '@next/third-parties/google';

export default function GoogleAnalyticsTracker({ gaId }) {
  const pathname = usePathname();
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    sendGAEvent('event', 'page_view', {
      page_path: `${pathname}${window.location.search}`,
      page_location: window.location.href,
      page_title: document.title,
      send_to: gaId,
    });
  }, [pathname, gaId]);

  return <GoogleAnalytics gaId={gaId} />;
}
