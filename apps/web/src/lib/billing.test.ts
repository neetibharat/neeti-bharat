import { describe, expect, it } from 'vitest';
import { formatPlanPrice, isValidGstin, preselectedPlan, withOffer } from './billing';

const plan = (key: string) => ({
  key,
  name: key,
  amountMinor: 599900,
  currency: 'INR',
  interval: 'monthly' as const,
  trialDays: 0,
  seatLimit: null,
  organizationLimit: null,
  taxPercent: 18,
  includesPlanName: null,
  storageLimitMb: null,
  features: [],
  highlights: [],
});

describe('billing helpers', () => {
  it('formats a price from the smallest unit', () => {
    expect(formatPlanPrice(plan('a'), 'en-IN')).toBe('₹5,999');
  });

  it('takes an offer off the price, and leaves it alone without one', () => {
    expect(withOffer(plan('a'), { percent: 50, endsAt: null }).amountMinor).toBe(299950);
    expect(withOffer(plan('a'), null).amountMinor).toBe(599900);
  });

  it('accepts an empty or well-formed GSTIN and refuses the rest', () => {
    expect(isValidGstin('')).toBe(true);
    expect(isValidGstin('29abcde1234f1z5')).toBe(true);
    expect(isValidGstin('not-a-gstin')).toBe(false);
  });

  it('preselects the named plan, else the first', () => {
    const plans = [plan('starter'), plan('growth')];
    expect(preselectedPlan(plans, 'growth')).toBe('growth');
    expect(preselectedPlan(plans, 'nope')).toBe('starter');
    expect(preselectedPlan([], 'growth')).toBeUndefined();
  });
});
