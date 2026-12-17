import type {
  BillingInvoicesResponse,
  BillingPlansResponse,
  BillingSummary,
  CheckoutResponse,
  CheckoutStatusResponse,
  OrganizationSummary,
} from '@neeti-bharat/shared';
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startTestApp, type Client, type TestApp } from './support/test-app';

const WEBHOOK_SECRET = 'whsec_end_to_end';
const BUYER = 'carol@buyer.test';
const realFetch = globalThis.fetch;

const planAmounts: number[] = [];
const world = {} as { app: TestApp; anonymous: Client; checkout: CheckoutResponse; org: string };
let clock = 1_790_000_000;

/** Razorpay is replaced by answers from a table; everything else, including calls to the test API, goes through. */
function fakeRazorpay() {
  let planCount = 0;
  let subCount = 0;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith('https://api.razorpay.com/v1')) return realFetch(input, init);
    if (url.includes('/invoices')) {
      const items = [
        {
          id: 'inv_1',
          status: 'paid',
          amount: 599900,
          currency: 'INR',
          created_at: 1_790_000_000,
          short_url: 'https://rzp.io/i/x',
        },
      ];
      return new Response(JSON.stringify({ items }), { status: 200 });
    }
    if (url.endsWith('/cancel'))
      return new Response(JSON.stringify({ id: 'cancelled' }), { status: 200 });
    if (url.endsWith('/plans')) planAmounts.push(JSON.parse(String(init?.body)).item.amount);
    const id = url.endsWith('/plans') ? `plan_${(planCount += 1)}` : `sub_${(subCount += 1)}`;
    return new Response(JSON.stringify({ id }), { status: 200 });
  });
}

async function send(
  event: string,
  eventId: string,
  secret = WEBHOOK_SECRET,
  subscription = 'sub_1',
  periodEnd = clock + 2_592_000,
) {
  clock += 10;
  const raw = JSON.stringify({
    event,
    created_at: clock,
    payload: { subscription: { entity: { id: subscription, current_end: periodEnd } } },
  });
  const signature = createHmac('sha256', secret).update(raw).digest('hex');
  return realFetch(`${world.app.baseUrl}/v1/billing/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': eventId,
    },
    body: raw,
  });
}

beforeAll(async () => {
  fakeRazorpay();
  world.app = await startTestApp({
    RAZORPAY_KEY_ID: 'rzp_test_e2e',
    RAZORPAY_KEY_SECRET: 'secret_e2e',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
  });
  world.anonymous = world.app.anonymous;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await world.app.stop();
});

describe('paid access', () => {
  it('lists the plans on sale and keeps the internal one out of sight', async () => {
    const { body } = await world.anonymous.get<BillingPlansResponse>('/v1/billing/plans');
    expect(body.enabled).toBe(true);
    expect(body.plans.map((plan) => plan.key)).toEqual(['starter', 'growth', 'scale']);
    expect(body.offer).toBeNull();
  });

  it('refuses a plan that is not on sale, and a bad GST number', async () => {
    const bad = { email: BUYER, name: 'Carol' };
    expect(
      (await world.anonymous.post('/v1/billing/checkout', { ...bad, planKey: 'internal' })).status,
    ).toBe(404);
    expect(
      (
        await world.anonymous.post('/v1/billing/checkout', {
          ...bad,
          planKey: 'growth',
          gstin: 'nope',
        })
      ).status,
    ).toBe(400);
  });

  it('opens a checkout, and grants nothing until the payment is confirmed', async () => {
    const opened = await world.anonymous.post<CheckoutResponse>('/v1/billing/checkout', {
      planKey: 'growth',
      email: BUYER,
      name: 'Carol',
      company: 'Carol Pvt Ltd',
    });
    expect(opened.status).toBe(200);
    expect(opened.body.clientConfig).toEqual({ key: 'rzp_test_e2e', subscription_id: 'sub_1' });
    // Razorpay is asked for the price with 18% GST added: 5,999.00 becomes 7,078.82.
    expect(planAmounts).toEqual([707882]);
    world.checkout = opened.body;
    const status = await world.anonymous.get<CheckoutStatusResponse>(
      `/v1/billing/checkout/${world.checkout.subscriptionId}`,
    );
    expect(status.body.ready).toBe(false);
    await expect(world.app.signIn(BUYER)).rejects.toThrow(/No sign-in link/);
  });

  it('refuses a webhook whose signature does not match', async () => {
    expect((await send('subscription.charged', 'evt_bad', 'wrong')).status).toBe(400);
  });

  it('lets the buyer in once the charge is confirmed, and takes a repeated delivery in its stride', async () => {
    expect((await send('subscription.charged', 'evt_1')).status).toBe(200);
    expect((await send('subscription.charged', 'evt_1')).status).toBe(200);
    const status = await world.anonymous.get<CheckoutStatusResponse>(
      `/v1/billing/checkout/${world.checkout.subscriptionId}`,
    );
    expect(status.body.ready).toBe(true);
    await expect(world.app.signIn(BUYER)).resolves.toBeDefined();
  });

  it('puts the subscription on the organisation the buyer makes, and locks it when payment stops', async () => {
    const carol = await world.app.signIn(BUYER);
    const made = await carol.post<OrganizationSummary>('/v1/organizations', {
      name: 'Carol Pvt Ltd',
    });
    expect(made.status).toBe(201);
    const org = made.body.id;
    world.org = org;

    const plan = await carol.get<BillingSummary>('/v1/billing', org);
    expect(plan.body).toMatchObject({
      enabled: true,
      state: 'active',
      canCancel: true,
      plan: { key: 'growth' },
    });
    expect((await carol.get('/v1/breaches', org)).status).toBe(200);

    expect((await send('subscription.halted', 'evt_2')).status).toBe(200);
    const locked = await carol.get('/v1/breaches', org);
    expect(locked.status).toBe(402);
    expect(locked.body).toMatchObject({ code: 'SUBSCRIPTION_REQUIRED' });
    // Billing itself stays reachable, so the organisation can pay to get back in.
    expect((await carol.get<BillingSummary>('/v1/billing', org)).body.state).toBe('locked');

    expect((await send('subscription.charged', 'evt_3')).status).toBe(200);
    expect((await carol.get('/v1/breaches', org)).status).toBe(200);
  });

  it('refuses a new organisation to someone who has paid for nothing', async () => {
    const carol = await world.app.signIn(BUYER);
    await carol.post(
      '/v1/people',
      { name: 'Dave', email: 'dave@buyer.test', access: 'member' },
      world.org,
    );
    const dave = await world.app.signIn('dave@buyer.test');
    const refused = await dave.post('/v1/organizations', { name: 'Free Rider' });
    expect(refused.status).toBe(402);
    expect(refused.body).toMatchObject({ code: 'SUBSCRIPTION_REQUIRED' });
  });

  it('holds an organisation to the features of its plan', async () => {
    const opened = await world.anonymous.post<CheckoutResponse>('/v1/billing/checkout', {
      planKey: 'starter',
      email: 'erin@buyer.test',
      name: 'Erin',
    });
    expect(opened.status).toBe(200);
    expect(
      (await send('subscription.charged', 'evt_starter', WEBHOOK_SECRET, 'sub_2')).status,
    ).toBe(200);
    const erin = await world.app.signIn('erin@buyer.test');
    const org = (await erin.post<OrganizationSummary>('/v1/organizations', { name: 'Erin Co' }))
      .body.id;

    for (const path of [
      '/v1/breaches',
      '/v1/api-keys',
      '/v1/exports/audit-pack',
      '/v1/exports/csv/activity',
    ]) {
      const refused = await erin.get(path, org);
      expect([path, refused.status, (refused.body as { code?: string }).code]).toEqual([
        path,
        403,
        'PLAN_FEATURE',
      ]);
    }
    expect((await erin.get('/v1/exports/csv/people', org)).status).toBe(200);

    // Starter pays for one organisation, so a second is refused.
    const second = await erin.post('/v1/organizations', { name: 'Erin Two' });
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ code: 'ORGANIZATION_LIMIT', params: { limit: 1 } });
    expect(
      (await erin.get<{ canCreateOrganization: boolean }>('/v1/me')).body.canCreateOrganization,
    ).toBe(false);
    const plan = await erin.get<BillingSummary>('/v1/billing', org);
    expect(plan.body.plan).toMatchObject({ key: 'starter', features: [], storageLimitMb: 2048 });

    // Growth, which Carol is on, has API keys and breaches but not the audit export.
    const carol = await world.app.signIn(BUYER);
    expect((await carol.get('/v1/api-keys', world.org)).status).toBe(200);
    expect((await carol.get('/v1/breaches', world.org)).status).toBe(200);
    expect((await carol.get('/v1/exports/csv/activity', world.org)).status).toBe(403);
  });

  it('cancels at the end of the paid period: access stays until then, and the charges can be read', async () => {
    await world.anonymous.post('/v1/billing/checkout', {
      planKey: 'growth',
      email: 'frank@buyer.test',
      name: 'Frank',
    });
    const future = Math.floor(Date.now() / 1000) + 10 * 86_400;
    expect(
      (await send('subscription.charged', 'evt_f1', WEBHOOK_SECRET, 'sub_3', future)).status,
    ).toBe(200);
    const frank = await world.app.signIn('frank@buyer.test');
    const org = (await frank.post<OrganizationSummary>('/v1/organizations', { name: 'Frank Co' }))
      .body.id;

    expect((await frank.post('/v1/billing/cancel', undefined, org)).status).toBe(204);
    const after = await frank.get<BillingSummary>('/v1/billing', org);
    expect(after.body).toMatchObject({
      state: 'active',
      cancelsAtPeriodEnd: true,
      canCancel: false,
    });
    expect((await frank.post('/v1/billing/cancel', undefined, org)).status).toBe(204);

    // The provider ends the subscription, but the period already paid for has days left.
    expect(
      (await send('subscription.cancelled', 'evt_f2', WEBHOOK_SECRET, 'sub_3', future)).status,
    ).toBe(200);
    expect((await frank.get('/v1/breaches', org)).status).toBe(200);
    expect((await frank.get<BillingSummary>('/v1/billing', org)).body.state).toBe('active');

    const invoices = await frank.get<BillingInvoicesResponse>('/v1/billing/invoices', org);
    expect(invoices.body).toMatchObject({
      hasMore: false,
      items: [{ id: 'inv_1', status: 'paid', amountMinor: 599900, url: 'https://rzp.io/i/x' }],
    });

    // Once that period has run out, the organisation locks.
    const past = Math.floor(Date.now() / 1000) - 86_400;
    expect(
      (await send('subscription.cancelled', 'evt_f3', WEBHOOK_SECRET, 'sub_3', past)).status,
    ).toBe(200);
    expect((await frank.get('/v1/breaches', org)).status).toBe(402);

    // A locked organisation can buy again, and is let back in once the new plan is paid.
    const again = await frank.post<CheckoutResponse>(
      '/v1/billing/subscribe',
      { planKey: 'starter' },
      org,
    );
    expect(again.status).toBe(200);
    expect((await frank.get('/v1/breaches', org)).status).toBe(402);
    expect(
      (await send('subscription.charged', 'evt_f4', WEBHOOK_SECRET, 'sub_4', future)).status,
    ).toBe(200);
    expect((await frank.get('/v1/billing', org)).status).toBe(200);
    expect((await frank.get('/v1/exports/csv/people', org)).status).toBe(200);
    // The charges of the plan it left are still listed beside the new one's.
    const history = await frank.get<BillingInvoicesResponse>('/v1/billing/invoices', org);
    expect(history.body.items).toHaveLength(2);

    // One that is working has nothing to buy.
    expect((await frank.post('/v1/billing/subscribe', { planKey: 'growth' }, org)).status).toBe(
      409,
    );
  });

  it('does not sell a second plan to an email that already has one that works', async () => {
    const again = await world.anonymous.post('/v1/billing/checkout', {
      planKey: 'starter',
      email: BUYER,
      name: 'Carol',
    });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'ALREADY_SUBSCRIBED' });
  });

  it('lets an admin of a paid organisation start another on the same plan', async () => {
    const carol = await world.app.signIn(BUYER);
    await carol.post(
      '/v1/people',
      { name: 'Gina', email: 'gina@buyer.test', access: 'admin' },
      world.org,
    );
    const gina = await world.app.signIn('gina@buyer.test');
    expect(
      (await gina.get<{ canCreateOrganization: boolean }>('/v1/me')).body.canCreateOrganization,
    ).toBe(true);
    const made = await gina.post<OrganizationSummary>('/v1/organizations', { name: 'Gina Co' });
    expect(made.status).toBe(201);
    const summary = await gina.get<BillingSummary>('/v1/billing', made.body.id);
    expect(summary.body).toMatchObject({ state: 'active', plan: { key: 'growth' } });
  });

  it('lets one subscription pay for as many organisations as its plan allows', async () => {
    const carol = await world.app.signIn(BUYER);
    const own = async (name: string) =>
      carol.post<OrganizationSummary>('/v1/organizations', { name });
    // Carol Pvt Ltd and Gina Co already take two of the three.
    const second = await own('Carol Two');
    expect(second.status).toBe(201);
    const third = await own('Carol Three');
    expect(third.status).toBe(409);
    expect(third.body).toMatchObject({ code: 'ORGANIZATION_LIMIT', params: { limit: 3 } });

    // The answer follows the plan, whichever organisation they are in, and holds for an admin too.
    expect(
      (await carol.get<{ canCreateOrganization: boolean }>('/v1/me')).body.canCreateOrganization,
    ).toBe(false);
    const gina = await world.app.signIn('gina@buyer.test');
    expect(
      (await gina.get<{ canCreateOrganization: boolean }>('/v1/me')).body.canCreateOrganization,
    ).toBe(false);
    const summary = await carol.get<BillingSummary>('/v1/billing', second.body.id);
    expect(summary.body).toMatchObject({ state: 'active', organizationsUsed: 3 });
  });
});
