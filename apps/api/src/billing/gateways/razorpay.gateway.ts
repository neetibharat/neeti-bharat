import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Env } from '../../core/config/env.validation';
import {
  GatewayError,
  InvalidWebhookSignatureError,
  SubscriptionGateway,
  type GatewayEvent,
  type GatewayInvoice,
  type GatewayOffer,
  type GatewayEventType,
  type GatewayPlanInput,
  type GatewaySubscription,
  type GatewaySubscriptionInput,
} from './subscription-gateway';

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 20_000;
// A subscription needs a number of charges; this is long enough to be "until cancelled".
const CHARGES: Record<'monthly' | 'yearly', number> = { monthly: 120, yearly: 10 };

const EVENTS: Record<string, GatewayEventType> = {
  'subscription.authenticated': 'authenticated',
  'subscription.activated': 'activated',
  'subscription.charged': 'charged',
  'subscription.pending': 'payment_failed',
  'subscription.halted': 'halted',
  'subscription.cancelled': 'cancelled',
  'subscription.completed': 'completed',
};

interface RazorpayInvoice {
  id: string;
  status: string;
  amount: number;
  currency: string;
  created_at: number;
  short_url?: string | null;
}

const INVOICE_STATUS: Record<string, GatewayInvoice['status']> = {
  paid: 'paid',
  cancelled: 'void',
  expired: 'void',
};

const toInvoice = (invoice: RazorpayInvoice): GatewayInvoice => ({
  id: invoice.id,
  amountMinor: invoice.amount,
  currency: invoice.currency,
  status: INVOICE_STATUS[invoice.status] ?? 'open',
  issuedAt: new Date(invoice.created_at * 1000),
  url: invoice.short_url ?? null,
});

interface RazorpayWebhook {
  event?: string;
  created_at?: number;
  payload?: { subscription?: { entity?: { id?: string; current_end?: number | null } } };
}

function sign(secret: string, body: Buffer | string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

function matches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** Turns a verified webhook into our event. Null for an event we do not act on or one missing what we need. */
function toEvent(body: RazorpayWebhook, id: string | undefined): GatewayEvent | null {
  const entity = entityOf(body);
  const type = EVENTS[body.event ?? ''];
  const occurredAt = unixDate(body.created_at);
  if (!type || !entity?.id || !id || !occurredAt) return null;
  return {
    id,
    type,
    providerSubscriptionId: entity.id,
    occurredAt,
    currentPeriodEnd: unixDate(entity.current_end),
  };
}

const entityOf = (body: RazorpayWebhook) => body.payload?.subscription?.entity;

function unixDate(seconds: number | null | undefined): Date | null {
  return seconds ? new Date(seconds * 1000) : null;
}

/** The only file that knows Razorpay's API, fields and webhook shapes. */
@Injectable()
export class RazorpayGateway extends SubscriptionGateway {
  readonly provider = 'razorpay';
  private readonly keyId?: string;
  private readonly keySecret?: string;
  private readonly webhookSecret?: string;
  private readonly offerId?: string;
  private readonly offerPercent?: number;
  private readonly offerEndsAt: Date | null;

  constructor(config: ConfigService<Env, true>) {
    super();
    this.keyId = config.get('RAZORPAY_KEY_ID', { infer: true });
    this.keySecret = config.get('RAZORPAY_KEY_SECRET', { infer: true });
    this.webhookSecret = config.get('RAZORPAY_WEBHOOK_SECRET', { infer: true });
    this.offerId = config.get('RAZORPAY_OFFER_ID', { infer: true });
    this.offerPercent = config.get('RAZORPAY_OFFER_PERCENT', { infer: true });
    const endsAt = config.get('RAZORPAY_OFFER_ENDS_AT', { infer: true });
    this.offerEndsAt = endsAt ? new Date(endsAt) : null;
  }

  get offer(): GatewayOffer | null {
    if (!this.offerId || !this.offerPercent) return null;
    if (this.offerEndsAt && this.offerEndsAt.getTime() <= Date.now()) return null;
    return { percent: this.offerPercent, endsAt: this.offerEndsAt };
  }

  get environment(): string {
    return this.keyId?.startsWith('rzp_live_') ? 'live' : 'test';
  }

  get configured(): boolean {
    return Boolean(this.keyId && this.keySecret && this.webhookSecret);
  }

  async createPlan(input: GatewayPlanInput): Promise<string> {
    const plan = await this.call<{ id: string }>('/plans', {
      period: input.interval === 'yearly' ? 'yearly' : 'monthly',
      interval: 1,
      item: { name: input.name, amount: input.amountMinor, currency: input.currency },
    });
    return plan.id;
  }

  async createSubscription(input: GatewaySubscriptionInput): Promise<GatewaySubscription> {
    const created = await this.call<{ id: string }>('/subscriptions', {
      plan_id: input.providerPlanId,
      total_count: CHARGES[input.interval],
      quantity: 1,
      customer_notify: 1,
      ...(this.offer && { offer_id: this.offerId }),
      ...(input.firstChargeAt && { start_at: Math.floor(input.firstChargeAt.getTime() / 1000) }),
      notes: { reference: input.reference, email: input.customer.email },
    });
    return {
      providerSubscriptionId: created.id,
      clientConfig: { key: this.keyId ?? '', subscription_id: created.id },
    };
  }

  async cancelAtPeriodEnd(providerSubscriptionId: string): Promise<void> {
    await this.call(`/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`, {
      cancel_at_cycle_end: 1,
    });
  }

  async paymentPage(providerSubscriptionId: string): Promise<string | null> {
    const subscription = await this.request<{ short_url?: string | null }>(
      'GET',
      `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`,
    );
    return subscription.short_url ?? null;
  }

  async listInvoices(
    providerSubscriptionId: string,
    page: { skip: number; count: number },
  ): Promise<GatewayInvoice[]> {
    const query = new URLSearchParams({
      subscription_id: providerSubscriptionId,
      skip: String(page.skip),
      count: String(page.count),
    });
    const list = await this.request<{ items: RazorpayInvoice[] }>(
      'GET',
      '/invoices?' + query.toString(),
    );
    return list.items.map(toInvoice);
  }

  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent | null {
    this.assertSigned(rawBody, first(headers['x-razorpay-signature']));
    return toEvent(
      JSON.parse(rawBody.toString('utf8')) as RazorpayWebhook,
      first(headers['x-razorpay-event-id']),
    );
  }

  private assertSigned(rawBody: Buffer, signature: string | undefined): void {
    if (!this.webhookSecret || !matches(sign(this.webhookSecret, rawBody), signature)) {
      throw new InvalidWebhookSignatureError();
    }
  }

  private call<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    if (!this.configured) throw new GatewayError('Razorpay is not configured');
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    let response: Response;
    try {
      response = await fetch(`${API}${path}`, {
        method,
        headers: { authorization: `Basic ${auth}`, 'content-type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new GatewayError(`Razorpay could not be reached: ${String(error)}`);
    }
    if (!response.ok) {
      throw new GatewayError(
        `Razorpay refused: ${(await response.text()).slice(0, 300)}`,
        response.status,
      );
    }
    return (await response.json()) as T;
  }
}
