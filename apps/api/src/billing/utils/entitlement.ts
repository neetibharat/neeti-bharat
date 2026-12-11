import type { BillingState, SubscriptionStatus } from '@neeti-bharat/shared';

export interface EntitlementFields {
  status: SubscriptionStatus;
  currentPeriodEnd: Date | null;
}

/** A failed charge is still retried by the provider, so the organisation keeps working until it gives up (`halted`). */
const WORKING: ReadonlySet<SubscriptionStatus> = new Set(['trialing', 'active', 'past_due']);

/** Whether a subscription lets its organisation work now. A cancelled one works until the period it paid for ends. */
export function isEntitled(subscription: EntitlementFields, now: Date): boolean {
  if (WORKING.has(subscription.status)) return true;
  return (
    subscription.status === 'cancelled' &&
    subscription.currentPeriodEnd !== null &&
    subscription.currentPeriodEnd > now
  );
}

/** The state of an organisation on this subscription, or locked with none that works. */
export function stateOf(subscription: EntitlementFields | null, now: Date): BillingState {
  if (!subscription || !isEntitled(subscription, now)) return 'locked';
  // A cancelled one that is still inside its paid period counts as active.
  return subscription.status === 'cancelled' ? 'active' : (subscription.status as BillingState);
}
