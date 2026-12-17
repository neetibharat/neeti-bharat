'use client';

import type { BillingOffer, BillingPlanSummary } from '@neeti-bharat/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { formatPlanPrice, withOffer } from '@/lib/billing';

/** The words on the button that goes to payment: it names the plan and what it costs. */
export function useContinueLabel(
  plan: BillingPlanSummary | undefined,
  offer: BillingOffer | null,
): string {
  const t = useTranslations('billing.plan');
  const locale = useLocale();
  if (!plan) return t('continue');
  if (offer) {
    return t('continueWithOffer', {
      plan: plan.name,
      price: formatPlanPrice(withOffer(plan, offer), locale),
    });
  }
  return t('continueWith', {
    plan: plan.name,
    price: formatPlanPrice(plan, locale),
    interval: t(`interval.${plan.interval}`),
  });
}

/** Sits under the plans and says which one is chosen, so the way forward is never in doubt. */
export function PlanCheckoutBar({
  plan,
  offer,
  isLoading,
  onPress,
}: {
  plan: BillingPlanSummary | undefined;
  offer: BillingOffer | null;
  isLoading: boolean;
  onPress: () => void;
}) {
  const t = useTranslations('billing.plan');
  const label = useContinueLabel(plan, offer);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-surface-muted p-4">
      <p className="text-label text-fg-muted" aria-live="polite">
        {plan ? t('selected', { plan: plan.name }) : t('chooseOne')}
      </p>
      <Button size="lg" onPress={onPress} isLoading={isLoading} isDisabled={!plan}>
        {label}
      </Button>
    </div>
  );
}
