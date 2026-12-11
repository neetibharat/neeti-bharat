import type { BillingSummary, PlanFeature } from '@neeti-bharat/shared';
import { describe, expect, it } from 'vitest';
import { bytesToMb, hasFeature, organizationsFull, seatsFull, storageLimitLabel } from './plan';

function summary(
  over: Partial<BillingSummary> = {},
  features: PlanFeature[] = [],
  seatLimit: number | null = 5,
  organizationLimit: number | null = 1,
): BillingSummary {
  return {
    enabled: true,
    state: 'active',
    plan: { key: 'starter', name: 'Starter', features, seatLimit, organizationLimit },
    seatsUsed: 0,
    storageUsedBytes: 0,
    organizationsUsed: 0,
    ...over,
  } as unknown as BillingSummary;
}

describe('hasFeature', () => {
  it('is true everywhere billing is off or unknown', () => {
    expect(hasFeature(null, 'api_keys')).toBe(true);
    expect(hasFeature(summary({ enabled: false }), 'api_keys')).toBe(true);
  });

  it('follows the plan when billing is on', () => {
    expect(hasFeature(summary({}, ['api_keys']), 'api_keys')).toBe(true);
    expect(hasFeature(summary({}, ['api_keys']), 'breach_workflow')).toBe(false);
    expect(hasFeature(summary({ plan: null }), 'api_keys')).toBe(false);
  });
});

describe('seatsFull', () => {
  it('is true once members and invitations fill the plan', () => {
    expect(seatsFull(summary({ seatsUsed: 5 }))).toBe(true);
    expect(seatsFull(summary({ seatsUsed: 4 }))).toBe(false);
  });

  it('is never true without a limit, without billing, or without a plan', () => {
    expect(seatsFull(summary({ seatsUsed: 900 }, [], null))).toBe(false);
    expect(seatsFull(summary({ enabled: false, seatsUsed: 900 }))).toBe(false);
    expect(seatsFull(null)).toBe(false);
    expect(seatsFull(summary({ plan: null, seatsUsed: 9 }))).toBe(false);
  });
});

describe('storage helpers', () => {
  it('states a limit in whole gigabytes where it divides evenly', () => {
    expect(storageLimitLabel(2048)).toEqual({ unit: 'gb', value: 2 });
    expect(storageLimitLabel(1500)).toEqual({ unit: 'mb', value: 1500 });
  });

  it('turns bytes into megabytes', () => {
    expect(bytesToMb(5 * 1024 * 1024)).toBe(5);
  });
});

describe('organizationsFull', () => {
  it('is false where billing is off, unknown or the plan has no limit', () => {
    expect(organizationsFull(null)).toBe(false);
    expect(organizationsFull(summary({ enabled: false, organizationsUsed: 9 }))).toBe(false);
    expect(organizationsFull(summary({ organizationsUsed: 9 }, [], 5, null))).toBe(false);
  });

  it('is true once the organisations on the subscription reach the limit', () => {
    expect(organizationsFull(summary({ organizationsUsed: 0 }, [], 5, 3))).toBe(false);
    expect(organizationsFull(summary({ organizationsUsed: 2 }, [], 5, 3))).toBe(false);
    expect(organizationsFull(summary({ organizationsUsed: 3 }, [], 5, 3))).toBe(true);
  });
});
