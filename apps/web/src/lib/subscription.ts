import type { BillingSummary } from '@neeti-bharat/shared';

export type SubscriptionBadgeKey =
  'none' | 'trialing' | 'active' | 'past_due' | 'locked' | 'cancels';
export type SubscriptionBadgeColor = 'gray' | 'brand' | 'success' | 'warning' | 'danger';

const COLOR: Record<SubscriptionBadgeKey, SubscriptionBadgeColor> = {
  none: 'gray',
  trialing: 'brand',
  active: 'success',
  past_due: 'danger',
  locked: 'danger',
  cancels: 'warning',
};

/** How the subscription is labelled. One that is cancelled but still inside its paid period says so, not "Active". */
export function subscriptionBadge(billing: BillingSummary): {
  key: SubscriptionBadgeKey;
  color: SubscriptionBadgeColor;
} {
  const working = billing.state !== 'none' && billing.state !== 'locked';
  const key = billing.cancelsAtPeriodEnd && working ? 'cancels' : billing.state;
  return { key, color: COLOR[key] };
}

/** How full a limit is, from 0 to 100. Null when there is no limit to be full against. */
export function usagePercent(used: number, limit: number | null | undefined): number | null {
  if (limit === null || limit === undefined || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

/** The bar's colour: calm until it is nearly full, then a warning, then red at the limit. */
export function usageTone(percent: number): 'brand' | 'accent' | 'danger' {
  if (percent >= 100) return 'danger';
  return percent >= 80 ? 'accent' : 'brand';
}
