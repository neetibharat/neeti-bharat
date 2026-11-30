import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ATTRIBUTION_PARAMS,
  touchFromCookieHeader,
  type AttributionParam,
  type Touch,
} from '@neeti-bharat/shared';
import type { Env } from '../config/env.validation';

const TIMEOUT_MS = 4000;
const CLICK_IDS: AttributionParam[] = [
  'gclid',
  'gbraid',
  'wbraid',
  'fbclid',
  'li_fat_id',
  'msclkid',
];

export type LeadKind = 'lead' | 'booking' | 'other';

export interface LeadEvent {
  kind: LeadKind;
  /** Stable for this event, so sending it twice counts once. Never an email address or a phone number. */
  externalRef: string;
  /** The visitor's `Cookie` header, from which the campaign they arrived with is read if they agreed to it. */
  cookieHeader?: string | null;
}

/**
 * The body Geolytics accepts for one lead: allowed fields only. Geolytics stores tracking values and refuses names,
 * emails and phone numbers, so nothing about the person goes here, only the campaign, an opaque reference and the page.
 */
export function leadBody(event: LeadEvent, touch: Touch): Record<string, string> {
  const body: Record<string, string> = {
    kind: event.kind,
    external_ref: event.externalRef.slice(0, 200),
  };
  for (const key of ATTRIBUTION_PARAMS) {
    const value = touch[key];
    if (!value) continue;
    // Geolytics keeps one click id; the first found wins, so send no more than one.
    if (CLICK_IDS.includes(key) && CLICK_IDS.some((other) => other in body)) continue;
    body[key] = value;
  }
  if (touch.landing?.startsWith('/')) body.landing_url = touch.landing;
  return body;
}

/**
 * Tells Geolytics that someone signed up, so ad spend can be set against the sign-ups it brought in. Off unless
 * GEOLYTICS_INGEST_URL and GEOLYTICS_INGEST_TOKEN are both set. It never throws and is never awaited by a request that
 * matters: an account must not fail to be made because analytics is down.
 */
@Injectable()
export class LeadTrackingService {
  private readonly logger = new Logger(LeadTrackingService.name);
  private readonly url: string | undefined;
  private readonly token: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.url = config.get('GEOLYTICS_INGEST_URL', { infer: true });
    this.token = config.get('GEOLYTICS_INGEST_TOKEN', { infer: true });
  }

  get enabled(): boolean {
    return Boolean(this.url && this.token);
  }

  /** A new account was made. */
  recordSignup(userId: string, cookieHeader: string | null | undefined): Promise<void> {
    return this.send({ kind: 'lead', externalRef: `signup:${userId}`, cookieHeader });
  }

  async send(event: LeadEvent): Promise<void> {
    if (!this.url || !this.token) return;
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
        body: JSON.stringify(leadBody(event, touchFromCookieHeader(event.cookieHeader))),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) this.logger.warn(`Geolytics refused a lead: ${response.status}`);
    } catch (error) {
      this.logger.warn(`Could not send a lead to Geolytics: ${String(error)}`);
    }
  }
}
