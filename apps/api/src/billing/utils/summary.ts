import type { BillingSummary } from '@neeti-bharat/shared';
import type { BillingPlan, Subscription } from '../../generated/prisma/client';
import { stateOf } from './entitlement';
import { toPlanSummary } from './plan-mapper';

export const NO_PLAN = {
  plan: null,
  periodEndsAt: null,
  trialEndsAt: null,
  cancelsAtPeriodEnd: false,
  canCancel: false,
};

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;

/** What an organisation on this subscription sees. */
export function summaryOf(
  current: Subscription & { plan: BillingPlan },
  usage: { seats: number; storageBytes: number; organizations: number },
  now: Date,
  planNames: Record<string, string>,
): BillingSummary {
  return {
    enabled: true,
    state: stateOf(current, now),
    plan: toPlanSummary(current.plan, planNames),
    periodEndsAt: iso(current.currentPeriodEnd),
    trialEndsAt: current.status === 'trialing' ? iso(current.trialEndsAt) : null,
    cancelsAtPeriodEnd: current.cancelAtPeriodEnd,
    canCancel: current.providerSubscriptionId !== null && !current.cancelAtPeriodEnd,
    seatsUsed: usage.seats,
    storageUsedBytes: usage.storageBytes,
    organizationsUsed: usage.organizations,
  };
}
