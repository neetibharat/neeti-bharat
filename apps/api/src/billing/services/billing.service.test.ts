import { describe, expect, it, vi } from 'vitest';
import type { ActivityService } from '../../activity/services/activity.service';
import { runInOrganization } from '../../core/org/org-context';
import type { SubscriptionGateway } from '../gateways/subscription-gateway';
import type { PlanRepository } from '../repositories/plan.repository';
import type { UsageRepository } from '../repositories/usage.repository';
import type { SubscriptionRepository } from '../repositories/subscription.repository';
import { BillingService } from './billing.service';

const row = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  status: 'active',
  currentPeriodEnd: null,
  providerSubscriptionId: 'sub_1',
  plan: {
    name: 'Starter',
    seatLimit: 5,
    organizationLimit: 3,
    features: ['api_keys'],
    storageLimitMb: 1,
  },
  organizationCount: 0,
  ...over,
});

const PERSON = { id: 'u1', email: 'a@x.in' };

function build({
  enabled = true,
  rows = [row()] as unknown[],
  used = 0,
  bought = [] as unknown[],
} = {}) {
  const gateway = {
    configured: enabled,
    cancelAtPeriodEnd: vi.fn(),
  } as unknown as SubscriptionGateway;
  const subscriptions = {
    forOrganization: vi.fn().mockResolvedValue(rows[0] ?? null),
    findBoughtBy: vi.fn().mockResolvedValue(bought),
    findUsableBy: vi.fn().mockResolvedValue(bought),
    attachToOrganization: vi.fn().mockResolvedValue(undefined),
    organizationIds: vi.fn().mockResolvedValue(['o1', 'o2']),
    update: vi.fn().mockResolvedValue(undefined),
  } as unknown as SubscriptionRepository;
  const seats = {
    countSeats: vi.fn().mockResolvedValue(used),
    storageBytes: vi.fn().mockResolvedValue(used),
  } as unknown as UsageRepository;
  const activity = { record: vi.fn().mockResolvedValue(undefined) } as unknown as ActivityService;
  const service = new BillingService(gateway, {} as PlanRepository, subscriptions, seats, activity);
  return { service, gateway, subscriptions, activity, seats };
}

describe('BillingService.assertWorking', () => {
  it('lets everyone in when billing is off', async () => {
    await expect(
      build({ enabled: false, rows: [] }).service.assertWorking('o1'),
    ).resolves.toBeUndefined();
  });

  it('refuses an organisation with nothing that works, and lets one with a live plan in', async () => {
    await expect(build({ rows: [] }).service.assertWorking('o1')).rejects.toMatchObject({
      code: 'SUBSCRIPTION_REQUIRED',
    });
    await expect(
      build({ rows: [row({ status: 'halted' })] }).service.assertWorking('o1'),
    ).rejects.toMatchObject({
      code: 'SUBSCRIPTION_REQUIRED',
    });
    await expect(build().service.assertWorking('o1')).resolves.toBeUndefined();
  });
});

describe('BillingService.assertSeatFree', () => {
  const inOrg = <T>(work: () => Promise<T>) => runInOrganization('o1', work);

  it('refuses another invitation once members and open invitations fill the plan', async () => {
    await expect(inOrg(() => build({ used: 5 }).service.assertSeatFree())).rejects.toMatchObject({
      code: 'SEAT_LIMIT',
      params: { limit: 5 },
    });
    await expect(inOrg(() => build({ used: 4 }).service.assertSeatFree())).resolves.toBeUndefined();
  });

  it('has no limit on an unlimited plan or when billing is off', async () => {
    const unlimited = row({ plan: { name: 'Internal', seatLimit: null } });
    await expect(
      inOrg(() => build({ rows: [unlimited], used: 900 }).service.assertSeatFree()),
    ).resolves.toBeUndefined();
    await expect(
      inOrg(() => build({ enabled: false, used: 900 }).service.assertSeatFree()),
    ).resolves.toBeUndefined();
  });
});

describe('BillingService.cancel', () => {
  it('stops the next charge once and records it', async () => {
    const { service, gateway, subscriptions, activity } = build();
    await runInOrganization('o1', () => service.cancel({ id: 'u1', label: 'Asha' }));
    expect(gateway.cancelAtPeriodEnd).toHaveBeenCalledWith('sub_1');
    expect(subscriptions.update).toHaveBeenCalledWith('s1', { cancelAtPeriodEnd: true });
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUBSCRIPTION_CANCELLED' }),
    );
  });

  it('does nothing for one already cancelled', async () => {
    const { service, gateway } = build({ rows: [row({ cancelAtPeriodEnd: true })] });
    await runInOrganization('o1', () => service.cancel({ id: 'u1', label: 'Asha' }));
    expect(gateway.cancelAtPeriodEnd).not.toHaveBeenCalled();
  });
});

describe('BillingService plan features and storage', () => {
  const inOrg = <T>(work: () => Promise<T>) => runInOrganization('o1', work);

  it('refuses a route whose feature the plan lacks, and allows one it has', async () => {
    const { service } = build();
    await expect(service.assertWorking('o1', ['api_keys'])).resolves.toBeUndefined();
    await expect(service.assertWorking('o1', ['breach_workflow'])).rejects.toMatchObject({
      code: 'PLAN_FEATURE',
    });
  });

  it('ignores a feature name the app does not know, so a typo in a row unlocks nothing', async () => {
    const odd = row({ plan: { name: 'X', seatLimit: null, features: ['audit_exprot'] } });
    await expect(
      build({ rows: [odd] }).service.assertWorking('o1', ['audit_export']),
    ).rejects.toMatchObject({
      code: 'PLAN_FEATURE',
    });
  });

  it('refuses a file that would pass the plan storage, and allows one that fits', async () => {
    const mb = 1024 * 1024;
    await expect(
      inOrg(() => build({ used: mb - 10 }).service.assertStorageFree(5)),
    ).resolves.toBeUndefined();
    await expect(
      inOrg(() => build({ used: mb - 10 }).service.assertStorageFree(11)),
    ).rejects.toMatchObject({
      code: 'STORAGE_LIMIT',
    });
  });
});

describe('BillingService organisations per plan', () => {
  const withPlan = (organizationLimit: number | null, organizationCount: number) =>
    row({
      organizationCount,
      plan: { name: 'Growth', seatLimit: 5, organizationLimit, features: [], storageLimitMb: null },
    });

  it('refuses a new organisation to someone who has bought nothing', async () => {
    await expect(build().service.assertMayCreateOrganization(PERSON)).rejects.toMatchObject({
      code: 'SUBSCRIPTION_REQUIRED',
    });
  });

  it('refuses one when every plan they bought already pays for as many as it allows', async () => {
    const full = build({ bought: [withPlan(3, 3)] });
    await expect(full.service.assertMayCreateOrganization(PERSON)).rejects.toMatchObject({
      code: 'ORGANIZATION_LIMIT',
      params: { limit: 3 },
    });
    await expect(
      build({ bought: [withPlan(3, 2)] }).service.assertMayCreateOrganization(PERSON),
    ).resolves.toBeUndefined();
    await expect(
      build({ bought: [withPlan(null, 40)] }).service.assertMayCreateOrganization(PERSON),
    ).resolves.toBeUndefined();
  });

  it('puts a new organisation on the first plan that has room, skipping a full one', async () => {
    const { service, subscriptions } = build({
      bought: [
        { ...withPlan(1, 1), id: 'full' },
        { ...withPlan(3, 1), id: 'roomy' },
      ],
    });
    await service.claimFor({ id: 'u1', email: 'A@x.in' }, 'org-new');
    expect(subscriptions.findUsableBy).toHaveBeenCalledWith({ id: 'u1', email: 'a@x.in' });
    expect(subscriptions.attachToOrganization).toHaveBeenCalledWith('org-new', 'roomy');
  });
});

describe('BillingService shared usage', () => {
  const inOrg = <T>(work: () => Promise<T>) => runInOrganization('o1', work);

  it('counts members and storage across every organisation the subscription pays for', async () => {
    const { service, seats } = build({ used: 1 });
    await inOrg(() => service.assertSeatFree());
    await inOrg(() => service.assertStorageFree(1));
    expect(seats.countSeats).toHaveBeenCalledWith(['o1', 'o2'], expect.any(Date));
    expect(seats.storageBytes).toHaveBeenCalledWith(['o1', 'o2']);
  });

  it('refuses an invitation when the people across all of them fill the plan', async () => {
    await expect(inOrg(() => build({ used: 5 }).service.assertSeatFree())).rejects.toMatchObject({
      code: 'SEAT_LIMIT',
    });
  });
});

describe('BillingService.canCreateOrganization', () => {
  it('follows what the person bought, and is always true where billing is off', async () => {
    const plan = (limit: number | null, count: number) => ({
      ...row(),
      organizationCount: count,
      plan: {
        name: 'Growth',
        seatLimit: 5,
        organizationLimit: limit,
        features: [],
        storageLimitMb: null,
      },
    });
    expect(await build({ enabled: false }).service.canCreateOrganization(PERSON)).toBe(true);
    expect(await build().service.canCreateOrganization(PERSON)).toBe(false);
    expect(await build({ bought: [plan(3, 3)] }).service.canCreateOrganization(PERSON)).toBe(false);
    expect(await build({ bought: [plan(3, 2)] }).service.canCreateOrganization(PERSON)).toBe(true);
  });
});
