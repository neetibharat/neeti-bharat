import type { BillingPlanSummary } from '@neeti-bharat/shared';
import { describe, expect, it } from 'vitest';
import { planLimitRows } from './plan-card';

const plan = (over: Partial<BillingPlanSummary> = {}): BillingPlanSummary => ({
  key: 'growth',
  name: 'Growth',
  amountMinor: 599900,
  taxPercent: 18,
  currency: 'INR',
  interval: 'monthly',
  trialDays: 0,
  seatLimit: 25,
  organizationLimit: 3,
  includesPlanName: 'Starter',
  storageLimitMb: 20480,
  features: [],
  highlights: [],
  ...over,
});

const say = (message: string, count: number) => `${message}:${count}`;

describe('planLimitRows', () => {
  it('lists members, organisations and storage, in that order', () => {
    expect(planLimitRows(plan(), say)).toEqual([
      { id: 'seats', text: 'seats:25' },
      { id: 'organizations', text: 'organizations:3' },
      { id: 'storage', text: 'storage.gb:20' },
    ]);
  });

  it('states a limit that does not apply instead of leaving it out', () => {
    const rows = planLimitRows(
      plan({ seatLimit: null, organizationLimit: null, storageLimitMb: null }),
      say,
    );
    expect(rows.map((row) => row.text)).toEqual([
      'unlimitedSeats:0',
      'unlimitedOrganizations:0',
      'unlimitedStorage:0',
    ]);
  });

  it('gives storage that is not whole gigabytes in megabytes', () => {
    expect(planLimitRows(plan({ storageLimitMb: 500 }), say)[2]).toEqual({
      id: 'storage',
      text: 'storage.mb:500',
    });
  });
});
