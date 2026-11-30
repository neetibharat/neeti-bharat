'use client';

import { useEffect } from 'react';
import { recordVisit } from '@/lib/attribution-cookie';

/** Renders nothing. On the sign-in page it notes a visit that came straight from a campaign link, if the visitor agreed to that. */
export function AttributionCapture() {
  useEffect(() => {
    recordVisit();
  }, []);
  return null;
}
