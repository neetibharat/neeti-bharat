/**
 * Where a visitor came from, kept in one first-party cookie (`nb_attr`, on the parent domain shared with the marketing
 * site) so a sign-up days after the first visit can still say which campaign brought them. Only tracking values are kept:
 * UTM tags, the ad click id, the referring site's host and a page path. Never a name, an email address or a full
 * referrer address (which can carry them). Nothing is read or stored unless the visitor agreed (`nb_consent=granted`).
 *
 * The marketing site has its own copy of this logic in `src/lib/tracking/attribution.ts`: keep the two in step.
 */

export const ATTRIBUTION_COOKIE = 'nb_attr';
export const CONSENT_COOKIE = 'nb_consent';
export const ATTRIBUTION_DAYS = 90;

export const ATTRIBUTION_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'gbraid',
  'wbraid',
  'fbclid',
  'li_fat_id',
  'msclkid',
] as const;
export type AttributionParam = (typeof ATTRIBUTION_PARAMS)[number];

/** One visit: the tracking values it carried, where it came from and where it landed. */
export type Touch = Partial<Record<AttributionParam, string>> & {
  /** The referring site's host, nothing more. */
  referrer?: string;
  /** The page's path, without its query string. */
  landing?: string;
  /** When, as an ISO time. */
  at?: string;
};

export interface Attribution {
  /** The first visit ever seen. Never replaced. */
  first: Touch;
  /** The latest visit that carried a UTM tag or a click id. */
  last?: Touch;
}

const MAX_VALUE = 120;
const clip = (v: unknown): string | undefined => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, MAX_VALUE) : undefined;
};

/** The host of an address, with no port, path or query: all that is kept of a referrer. */
const hostOf = (referrer: string): string | undefined => {
  const match = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(referrer.trim());
  return match?.[1] ? match[1].toLowerCase().slice(0, MAX_VALUE) : undefined;
};

/** One value out of a query string such as `?utm_source=google`, decoded; undefined if absent or malformed. */
const queryValue = (search: string, key: string): string | undefined => {
  for (const pair of search.replace(/^\?/, '').split('&')) {
    const eq = pair.indexOf('=');
    if ((eq === -1 ? pair : pair.slice(0, eq)) !== key) continue;
    try {
      return decodeURIComponent((eq === -1 ? '' : pair.slice(eq + 1)).replace(/\+/g, ' '));
    } catch {
      return undefined;
    }
  }
  return undefined;
};

/** Keeps only the known keys, clipped, from anything read off a cookie or posted. */
export function cleanTouch(raw: unknown): Touch {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: Touch = {};
  for (const key of ATTRIBUTION_PARAMS) {
    const value = clip(source[key]);
    if (value) out[key] = value;
  }
  const referrer = clip(source.referrer);
  const landing = clip(source.landing);
  const at = clip(source.at);
  if (referrer) out.referrer = referrer;
  if (landing) out.landing = landing;
  if (at) out.at = at;
  return out;
}

export const touchHasParams = (touch: Touch | undefined): boolean =>
  Boolean(touch && ATTRIBUTION_PARAMS.some((key) => touch[key]));

/** The visit that a page view is: its tracking values, its referrer's host and its path. */
export function touchFromVisit(
  search: string,
  referrer: string,
  pathname: string,
  now = new Date(),
): Touch {
  const touch: Touch = { at: now.toISOString() };
  for (const key of ATTRIBUTION_PARAMS) {
    const value = clip(queryValue(search, key));
    if (value) touch[key] = value;
  }
  const host = referrer ? hostOf(referrer) : undefined;
  if (host) touch.referrer = host;
  const landing = clip(pathname);
  if (landing) touch.landing = landing;
  return touch;
}

/** Folds a new visit into what is stored: the first visit stays, the last one moves only if the new visit carries tracking values. */
export function mergeVisit(stored: Attribution | null, visit: Touch): Attribution {
  const first = stored?.first && Object.keys(stored.first).length ? stored.first : visit;
  const last = touchHasParams(visit) ? visit : stored?.last;
  return last ? { first, last } : { first };
}

/** What a lead is credited to: the latest campaign visit, else the first visit. */
export function creditedTouch(stored: Attribution | null | undefined): Touch {
  if (!stored) return {};
  return stored.last && touchHasParams(stored.last) ? stored.last : stored.first;
}

export const encodeAttribution = (value: Attribution): string =>
  encodeURIComponent(JSON.stringify(value));

export function decodeAttribution(raw: string | null | undefined): Attribution | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as { first?: unknown; last?: unknown };
    const first = cleanTouch(parsed.first);
    const last = cleanTouch(parsed.last);
    if (!Object.keys(first).length && !Object.keys(last).length) return null;
    return Object.keys(last).length ? { first, last } : { first };
  } catch {
    return null;
  }
}

/** One cookie's value out of a `Cookie` request header, or null. */
export function cookieFromHeader(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) return trimmed.slice(name.length + 1);
  }
  return null;
}

/** What a request's cookies credit the visitor to. Empty unless they agreed to the cookie. */
export function touchFromCookieHeader(header: string | null | undefined): Touch {
  if (cookieFromHeader(header, CONSENT_COOKIE) !== 'granted') return {};
  return creditedTouch(decodeAttribution(cookieFromHeader(header, ATTRIBUTION_COOKIE)));
}
