'use client';

import type { BillingPlanSummary } from '@neeti-bharat/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { formatPlanPrice } from '@/lib/billing';

/** The words on the button that goes to payment: it names the plan and what it costs. */
export function useContinueLabel(plan: BillingPlanSummary | undefined): string {
  const t = useTranslations('billing.plan');
  const locale = useLocale();
  if (!plan) return t('continue');
  return t('continueWith', {
    plan: plan.name,
    price: formatPlanPrice(plan, locale),
    interval: t(`interval.${plan.interval}`),
  });
}

/** Sits under the plans and says which one is chosen, so the way forward is never in doubt. */
export function PlanCheckoutBar({
  plan,
  isLoading,
  onPress,
}: {
  plan: BillingPlanSummary | undefined;
  isLoading: boolean;
  onPress: () => void;
}) {
  const t = useTranslations('billing.plan');
  const label = useContinueLabel(plan);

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
