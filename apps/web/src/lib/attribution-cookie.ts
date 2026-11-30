import {
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_DAYS,
  CONSENT_COOKIE,
  cookieFromHeader,
  decodeAttribution,
  encodeAttribution,
  mergeVisit,
  touchFromVisit,
} from '@neeti-bharat/shared';

/** The parent domain shared with the marketing site, such as `.nitibharat.com`. Empty on localhost, where cookies are shared across ports. */
const COOKIE_DOMAIN = process.env.NEXT_PUBLIC_COOKIE_DOMAIN ?? '';

/**
 * Notes this page view in the campaign cookie, but only if the visitor already agreed to it on the marketing site
 * (`nb_consent=granted`). The app asks nothing itself and never turns the cookie on. Browser only.
 */
export function recordVisit(): void {
  try {
    const jar = document.cookie;
    if (cookieFromHeader(jar, CONSENT_COOKIE) !== 'granted') return;
    const stored = decodeAttribution(cookieFromHeader(jar, ATTRIBUTION_COOKIE));
    const visit = touchFromVisit(
      window.location.search,
      document.referrer,
      window.location.pathname,
    );
    const parts = [
      `${ATTRIBUTION_COOKIE}=${encodeAttribution(mergeVisit(stored, visit))}`,
      'Path=/',
      `Max-Age=${ATTRIBUTION_DAYS * 86400}`,
      'SameSite=Lax',
    ];
    if (COOKIE_DOMAIN) parts.push(`Domain=${COOKIE_DOMAIN}`);
    if (window.location.protocol === 'https:') parts.push('Secure');
    document.cookie = parts.join('; ');
  } catch {
    // Cookies blocked: nothing is tracked, and signing in does not depend on it.
  }
}
