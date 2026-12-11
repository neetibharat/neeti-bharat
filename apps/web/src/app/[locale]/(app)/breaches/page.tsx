import { setRequestLocale } from 'next-intl/server';
import { PlanGate } from '@/components/billing/plan-gate';
import { BreachesPage } from '@/components/breaches/breaches-page';
import { requireLocale } from '@/i18n/require-locale';

export default async function BreachesRoute({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale(requireLocale((await params).locale));

  return (
    <PlanGate feature="breach_workflow">
      <BreachesPage />
    </PlanGate>
  );
}
