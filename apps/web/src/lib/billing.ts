import { GSTIN_PATTERN, type BillingOffer, type BillingPlanSummary } from '@neeti-bharat/shared';

/** A plan's price per period, in the plan's own currency. Amounts are held in the smallest unit. */
export function formatPlanPrice(
  plan: Pick<BillingPlanSummary, 'amountMinor' | 'currency'>,
  locale: string,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: plan.currency,
    maximumFractionDigits: plan.amountMinor % 100 === 0 ? 0 : 2,
  }).format(plan.amountMinor / 100);
}

/** The plan with an offer's percent taken off its price, for what the first payment costs. */
export function withOffer<T extends Pick<BillingPlanSummary, 'amountMinor'>>(
  plan: T,
  offer: BillingOffer | null,
): T {
  if (!offer) return plan;
  return { ...plan, amountMinor: Math.round((plan.amountMinor * (100 - offer.percent)) / 100) };
}

/** An empty GSTIN is fine: it is optional. Anything typed must have the shape of one. */
export function isValidGstin(value: string): boolean {
  const gstin = value.trim().toUpperCase();
  return gstin === '' || GSTIN_PATTERN.test(gstin);
}

/** The plan a link names, if it is one of the plans on offer. */
export function preselectedPlan(
  plans: BillingPlanSummary[],
  key: string | undefined,
): string | undefined {
  return plans.find((plan) => plan.key === key)?.key ?? plans[0]?.key;
}
