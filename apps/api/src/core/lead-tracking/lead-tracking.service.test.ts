import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { ATTRIBUTION_COOKIE, CONSENT_COOKIE, encodeAttribution } from '@neeti-bharat/shared';
import type { Env } from '../config/env.validation';
import { LeadTrackingService, leadBody } from './lead-tracking.service';

const attribution = encodeAttribution({
  first: { landing: '/' },
  last: {
    utm_source: 'google',
    utm_campaign: 'dpdp-launch',
    gclid: 'abc123',
    fbclid: 'zzz',
    landing: '/demo',
  },
});
const agreed = `${CONSENT_COOKIE}=granted; ${ATTRIBUTION_COOKIE}=${attribution}`;

function build(values: Partial<Record<keyof Env, string>>) {
  const config = { get: (key: keyof Env) => values[key] } as unknown as ConfigService<Env, true>;
  return new LeadTrackingService(config);
}

const on = {
  GEOLYTICS_INGEST_URL: 'https://geo.example/api/v1/ads/leads/ingest',
  GEOLYTICS_INGEST_TOKEN: 'gla_secret_token',
};

afterEach(() => vi.unstubAllGlobals());

describe('leadBody', () => {
  it('sends allowed fields only, with one click id', () => {
    const body = leadBody(
      { kind: 'lead', externalRef: 'signup:u1' },
      {
        utm_source: 'google',
        gclid: 'abc123',
        fbclid: 'zzz',
        landing: '/demo',
        referrer: 'www.google.com',
      },
    );
    expect(body).toEqual({
      kind: 'lead',
      external_ref: 'signup:u1',
      utm_source: 'google',
      gclid: 'abc123',
      landing_url: '/demo',
    });
  });
});

describe('LeadTrackingService', () => {
  it('does nothing when it is not set up', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = build({});
    expect(service.enabled).toBe(false);
    await service.recordSignup('u1', agreed);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a sign-up with the campaign, authenticated by the token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await build(on).recordSignup('u1', agreed);

    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe(on.GEOLYTICS_INGEST_URL);
    expect(init.headers.Authorization).toBe('Bearer gla_secret_token');
    expect(JSON.parse(init.body)).toEqual({
      kind: 'lead',
      external_ref: 'signup:u1',
      utm_source: 'google',
      utm_campaign: 'dpdp-launch',
      gclid: 'abc123',
      landing_url: '/demo',
    });
  });

  it('still counts the sign-up, with no campaign, when the visitor did not agree', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await build(on).recordSignup(
      'u1',
      `${CONSENT_COOKIE}=denied; ${ATTRIBUTION_COOKIE}=${attribution}`,
    );
    const init = fetchMock.mock.calls[0]![1] as { body: string };
    expect(JSON.parse(init.body)).toEqual({ kind: 'lead', external_ref: 'signup:u1' });
  });

  it('never throws, whether Geolytics refuses or is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await expect(build(on).recordSignup('u1', agreed)).resolves.toBeUndefined();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    await expect(build(on).recordSignup('u1', agreed)).resolves.toBeUndefined();
  });

  it('sends no email, name or phone, whatever is in the cookie', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const sneaky = encodeAttribution({
      first: { utm_source: 'google' },
      email: 'a@b.com',
    } as never);
    await build(on).recordSignup(
      'u1',
      `${CONSENT_COOKIE}=granted; ${ATTRIBUTION_COOKIE}=${sneaky}`,
    );
    const init = fetchMock.mock.calls[0]![1] as { body: string };
    expect(init.body).not.toContain('a@b.com');
  });
});
