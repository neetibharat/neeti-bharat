import { describe, expect, it } from 'vitest';
import {
  ATTRIBUTION_COOKIE,
  CONSENT_COOKIE,
  cleanTouch,
  cookieFromHeader,
  creditedTouch,
  decodeAttribution,
  encodeAttribution,
  mergeVisit,
  touchFromCookieHeader,
  touchFromVisit,
} from './attribution.js';

const NOW = new Date('2026-11-30T10:00:00Z');
const AD =
  '?utm_source=google&utm_medium=cpc&utm_campaign=dpdp-launch&utm_content=ad-1&gclid=abc123';

describe('touchFromVisit', () => {
  it('keeps the campaign tags, the click id and the path', () => {
    expect(touchFromVisit(AD, '', '/', NOW)).toEqual({
      at: NOW.toISOString(),
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'dpdp-launch',
      utm_content: 'ad-1',
      gclid: 'abc123',
      landing: '/',
    });
  });

  it('keeps only the host of the referrer, never its path or query', () => {
    const touch = touchFromVisit('', 'https://www.google.com/search?q=a@b.com', '/demo', NOW);
    expect(touch.referrer).toBe('www.google.com');
    expect(JSON.stringify(touch)).not.toContain('a@b.com');
  });

  it('decodes values and ignores tags it does not know', () => {
    const touch = touchFromVisit('?utm_campaign=big%20sale&email=a%40b.com', '', '/', NOW);
    expect(touch.utm_campaign).toBe('big sale');
    expect(touch).not.toHaveProperty('email');
  });

  it('survives a malformed value', () => {
    expect(touchFromVisit('?utm_source=%E0%A4%A', '', '/', NOW).utm_source).toBeUndefined();
  });
});

describe('mergeVisit and creditedTouch', () => {
  it('credits the latest campaign visit, not a later plain visit', () => {
    const first = mergeVisit(null, touchFromVisit('', 'https://news.example/x', '/', NOW));
    const withAd = mergeVisit(first, touchFromVisit(AD, '', '/', NOW));
    const later = mergeVisit(withAd, touchFromVisit('', '', '/demo', NOW));
    expect(later.first.referrer).toBe('news.example');
    expect(creditedTouch(later).utm_source).toBe('google');
  });

  it('credits the first visit when no visit carried a campaign', () => {
    const stored = mergeVisit(
      mergeVisit(null, touchFromVisit('', '', '/', NOW)),
      touchFromVisit('', '', '/demo', NOW),
    );
    expect(creditedTouch(stored).landing).toBe('/');
  });

  it('never replaces the first visit', () => {
    const one = mergeVisit(null, touchFromVisit('?utm_source=a', '', '/', NOW));
    const two = mergeVisit(one, touchFromVisit('?utm_source=b', '', '/', NOW));
    expect(two.first.utm_source).toBe('a');
    expect(two.last?.utm_source).toBe('b');
  });
});

describe('the cookie', () => {
  it('round-trips', () => {
    const stored = mergeVisit(null, touchFromVisit(AD, '', '/', NOW));
    expect(decodeAttribution(encodeAttribution(stored))).toEqual(stored);
  });

  it('turns garbage into nothing', () => {
    expect(decodeAttribution('%7Bnot json')).toBeNull();
    expect(decodeAttribution('')).toBeNull();
    expect(decodeAttribution(encodeURIComponent('{"first":{"x":"y"}}'))).toBeNull();
  });

  it('keeps only known keys and clips long values', () => {
    const touch = cleanTouch({ utm_source: 'x'.repeat(500), email: 'a@b.com', gclid: 5 });
    expect(touch.utm_source).toHaveLength(120);
    expect(touch).not.toHaveProperty('email');
    expect(touch).not.toHaveProperty('gclid');
  });

  it('reads one cookie out of a header', () => {
    expect(cookieFromHeader('a=1; nb_consent=granted; b=2', CONSENT_COOKIE)).toBe('granted');
    expect(cookieFromHeader('a=1', CONSENT_COOKIE)).toBeNull();
    expect(cookieFromHeader(undefined, CONSENT_COOKIE)).toBeNull();
  });
});

describe('touchFromCookieHeader', () => {
  const cookie = `${ATTRIBUTION_COOKIE}=${encodeAttribution(mergeVisit(null, touchFromVisit(AD, '', '/', NOW)))}`;

  it('reads the campaign when the visitor agreed', () => {
    expect(touchFromCookieHeader(`${CONSENT_COOKIE}=granted; ${cookie}`).utm_campaign).toBe(
      'dpdp-launch',
    );
  });

  it('reads nothing without consent, however the cookie got there', () => {
    expect(touchFromCookieHeader(cookie)).toEqual({});
    expect(touchFromCookieHeader(`${CONSENT_COOKIE}=denied; ${cookie}`)).toEqual({});
  });

  it('reads nothing when there are no cookies', () => {
    expect(touchFromCookieHeader(null)).toEqual({});
  });
});
