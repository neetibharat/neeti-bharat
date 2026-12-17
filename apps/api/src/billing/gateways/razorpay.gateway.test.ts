import type { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../core/config/env.validation';
import { InvalidWebhookSignatureError } from './subscription-gateway';
import { RazorpayGateway } from './razorpay.gateway';

const SECRET = 'whsec';
const gateway = (values: Record<string, string | number | undefined> = {}) =>
  new RazorpayGateway({
    get: (key: string) =>
      ({
        RAZORPAY_KEY_ID: 'rzp_test_1',
        RAZORPAY_KEY_SECRET: 'sk',
        RAZORPAY_WEBHOOK_SECRET: SECRET,
        ...values,
      })[key],
  } as unknown as ConfigService<Env, true>);

const OFFER = { RAZORPAY_OFFER_ID: 'offer_abc', RAZORPAY_OFFER_PERCENT: 50 };

const body = (event: string) =>
  Buffer.from(
    JSON.stringify({
      event,
      created_at: 1_790_000_000,
      payload: { subscription: { entity: { id: 'sub_1', current_end: 1_792_000_000 } } },
    }),
  );
const headers = (raw: Buffer, secret = SECRET) => ({
  'x-razorpay-signature': createHmac('sha256', secret).update(raw).digest('hex'),
  'x-razorpay-event-id': 'evt_1',
});

afterEach(() => vi.unstubAllGlobals());

describe('RazorpayGateway.parseWebhook', () => {
  it('turns a signed subscription event into a neutral one', () => {
    const raw = body('subscription.charged');
    expect(gateway().parseWebhook(raw, headers(raw))).toEqual({
      id: 'evt_1',
      type: 'charged',
      providerSubscriptionId: 'sub_1',
      occurredAt: new Date(1_790_000_000_000),
      currentPeriodEnd: new Date(1_792_000_000_000),
    });
  });

  it('refuses a signature made with another secret, or none', () => {
    const raw = body('subscription.charged');
    expect(() => gateway().parseWebhook(raw, headers(raw, 'other'))).toThrow(
      InvalidWebhookSignatureError,
    );
    expect(() => gateway().parseWebhook(raw, {})).toThrow(InvalidWebhookSignatureError);
  });

  it('drops events it does not act on', () => {
    const raw = body('payment.captured');
    expect(gateway().parseWebhook(raw, headers(raw))).toBeNull();
  });
});

describe('RazorpayGateway', () => {
  it('tells test keys from live ones, so plans made in one mode are not used in the other', () => {
    expect(gateway().environment).toBe('test');
    expect(gateway({ RAZORPAY_KEY_ID: 'rzp_live_abc' }).environment).toBe('live');
  });

  it('is configured only with all three values', () => {
    expect(gateway().configured).toBe(true);
    expect(gateway({ RAZORPAY_WEBHOOK_SECRET: undefined }).configured).toBe(false);
  });

  it('opens a subscription with a later first charge for a trial, and hands the browser what it needs', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: { body: string }) => {
        calls.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
        return new Response(JSON.stringify({ id: 'sub_9' }), { status: 200 });
      }),
    );
    const result = await gateway().createSubscription({
      providerPlanId: 'plan_1',
      interval: 'monthly',
      reference: 'ours',
      firstChargeAt: new Date(1_790_000_000_000),
      customer: { name: 'A', email: 'a@x.in' },
    });
    expect(result).toEqual({
      providerSubscriptionId: 'sub_9',
      clientConfig: { key: 'rzp_test_1', subscription_id: 'sub_9' },
    });
    expect(calls[0]?.url).toBe('https://api.razorpay.com/v1/subscriptions');
    expect(calls[0]?.body).toMatchObject({ plan_id: 'plan_1', start_at: 1_790_000_000 });
  });

  it('links the configured offer to a new subscription, and sends none otherwise', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body) as Record<string, unknown>);
        return new Response(JSON.stringify({ id: 'sub_9' }), { status: 200 });
      }),
    );
    const input = {
      providerPlanId: 'plan_1',
      interval: 'monthly' as const,
      reference: 'ours',
      firstChargeAt: null,
      customer: { name: 'A', email: 'a@x.in' },
    };
    await gateway({ ...OFFER }).createSubscription(input);
    await gateway().createSubscription(input);
    await gateway({ ...OFFER, RAZORPAY_OFFER_ENDS_AT: '2020-01-01T00:00:00Z' }).createSubscription(
      input,
    );
    expect(bodies[0]).toMatchObject({ offer_id: 'offer_abc' });
    expect(bodies[1]).not.toHaveProperty('offer_id');
    expect(bodies[2]).not.toHaveProperty('offer_id');
  });

  it('offers a discount until its end date, and not after', () => {
    const ends = '2999-12-25T23:59:00Z';
    expect(gateway().offer).toBeNull();
    expect(gateway({ ...OFFER, RAZORPAY_OFFER_ENDS_AT: ends }).offer).toEqual({
      percent: 50,
      endsAt: new Date(ends),
    });
    expect(gateway({ ...OFFER, RAZORPAY_OFFER_ENDS_AT: '2020-01-01T00:00:00Z' }).offer).toBeNull();
  });

  it('reports a refusal as a gateway error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 400 })),
    );
    await expect(
      gateway().createPlan({ name: 'x', amountMinor: 1, currency: 'INR', interval: 'monthly' }),
    ).rejects.toMatchObject({ name: 'GatewayError', status: 400 });
  });

  it('lists the charges on a subscription in neutral terms', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url);
        const items = [
          {
            id: 'inv_1',
            status: 'paid',
            amount: 249900,
            currency: 'INR',
            created_at: 1_790_000_000,
            short_url: 'https://rzp.io/i/1',
          },
          {
            id: 'inv_2',
            status: 'expired',
            amount: 249900,
            currency: 'INR',
            created_at: 1_787_000_000,
          },
          {
            id: 'inv_3',
            status: 'issued',
            amount: 249900,
            currency: 'INR',
            created_at: 1_784_000_000,
          },
        ];
        return new Response(JSON.stringify({ items }), { status: 200 });
      }),
    );
    const invoices = await gateway().listInvoices('sub_1', { skip: 12, count: 13 });
    expect(urls[0]).toBe(
      'https://api.razorpay.com/v1/invoices?subscription_id=sub_1&skip=12&count=13',
    );
    expect(invoices.map((invoice) => [invoice.id, invoice.status, invoice.url])).toEqual([
      ['inv_1', 'paid', 'https://rzp.io/i/1'],
      ['inv_2', 'void', null],
      ['inv_3', 'open', null],
    ]);
  });

  it("reads the provider's page for a subscription, and says so when it has none", async () => {
    const answers = [{ short_url: 'https://rzp.io/rzp/abc' }, {}];
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url);
        return new Response(JSON.stringify(answers.shift()), { status: 200 });
      }),
    );
    expect(await gateway().paymentPage('sub_1')).toBe('https://rzp.io/rzp/abc');
    expect(await gateway().paymentPage('sub_1')).toBeNull();
    expect(urls[0]).toBe('https://api.razorpay.com/v1/subscriptions/sub_1');
  });
});
