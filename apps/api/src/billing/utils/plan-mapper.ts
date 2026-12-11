import { PLAN_FEATURES, type BillingPlanSummary, type PlanFeature } from '@neeti-bharat/shared';
import type { BillingPlan } from '../../generated/prisma/client';

/** The plan's features that this version of the app knows, so a typo in a row unlocks nothing. */
export const featuresOf = (plan: Pick<BillingPlan, 'features'>): PlanFeature[] =>
  PLAN_FEATURES.filter((feature) => plan.features.includes(feature));

/** What a buyer is charged: the price with its GST added, rounded to the smallest unit. */
export const chargedAmountMinor = (plan: Pick<BillingPlan, 'amountMinor' | 'taxPercent'>): number =>
  Math.round((plan.amountMinor * (100 + plan.taxPercent)) / 100);

/** `names` are the plan names by key, to say which plan this one builds on. */
export function toPlanSummary(
  plan: BillingPlan,
  names: Record<string, string>,
): BillingPlanSummary {
  return {
    key: plan.key,
    name: plan.name,
    amountMinor: plan.amountMinor,
    taxPercent: plan.taxPercent,
    currency: plan.currency,
    interval: plan.interval,
    trialDays: plan.trialDays,
    seatLimit: plan.seatLimit,
    organizationLimit: plan.organizationLimit,
    includesPlanName: plan.includesPlanKey ? (names[plan.includesPlanKey] ?? null) : null,
    storageLimitMb: plan.storageLimitMb,
    features: featuresOf(plan),
    highlights: plan.highlights,
  };
}
