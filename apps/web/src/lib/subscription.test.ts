import type { BillingSummary } from '@neeti-bharat/shared';
import { describe, expect, it } from 'vitest';
import { subscriptionBadge, usagePercent, usageTone } from './subscription';

const summary = (over: Partial<BillingSummary>) =>
  ({ state: 'active', cancelsAtPeriodEnd: false, ...over }) as BillingSummary;

describe('subscriptionBadge', () => {
  it('labels a live subscription by its state', () => {
    expect(subscriptionBadge(summary({}))).toEqual({ key: 'active', color: 'success' });
    expect(subscriptionBadge(summary({ state: 'trialing' })).key).toBe('trialing');
    expect(subscriptionBadge(summary({ state: 'past_due' })).color).toBe('danger');
  });

  it('says it cancels, not that it is active, once the end of the period is set', () => {
    expect(subscriptionBadge(summary({ cancelsAtPeriodEnd: true }))).toEqual({
      key: 'cancels',
      color: 'warning',
    });
  });

  it('keeps locked and no plan as they are, whatever the cancel flag says', () => {
    expect(subscriptionBadge(summary({ state: 'locked', cancelsAtPeriodEnd: true })).key).toBe(
      'locked',
    );
    expect(subscriptionBadge(summary({ state: 'none', cancelsAtPeriodEnd: true })).key).toBe(
      'none',
    );
  });
});

describe('usagePercent and usageTone', () => {
  it('is null without a limit, and never passes 100', () => {
    expect(usagePercent(10, null)).toBeNull();
    expect(usagePercent(0, 0)).toBeNull();
    expect(usagePercent(3, 5)).toBe(60);
    expect(usagePercent(9, 5)).toBe(100);
  });

  it('warns near the limit and turns red at it', () => {
    expect(usageTone(40)).toBe('brand');
    expect(usageTone(80)).toBe('accent');
    expect(usageTone(100)).toBe('danger');
  });
});
