'use client';

import { PLAN_FEATURES } from '@neeti-bharat/shared';
import type { BillingPlanSummary } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Badge } from '@/components/base/badge/badge';
import { Card } from '@/components/base/card/card';
import { useCurrentUser } from '@/components/providers/user-provider';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 py-3 last:border-b-0">
      <dt className="text-body text-fg-muted">{label}</dt>
      <dd className="text-body font-medium text-fg">{children}</dd>
    </div>
  );
}

/** What the signed-in person can do here: their role, and which features the organisation's plan includes. */
export function AccessCard({ plan }: { plan: BillingPlanSummary }) {
  const t = useTranslations('billing.subscription.access');
  const tRoles = useTranslations('roles');
  const tFeatures = useTranslations('billing.features');
  const role = useCurrentUser()?.role;

  return (
    <Card title={t('title')} description={role ? t(`role.${role}`) : undefined}>
      <dl>
        {role && (
          <Row label={t('yourRole')}>
            <Badge color="brand">{tRoles(role)}</Badge>
          </Row>
        )}
        {PLAN_FEATURES.map((feature) => {
          const included = plan.features.includes(feature);
          return (
            <Row key={feature} label={tFeatures(feature)}>
              <Badge color={included ? 'success' : 'gray'}>
                {t(included ? 'included' : 'notIncluded')}
              </Badge>
            </Row>
          );
        })}
      </dl>
    </Card>
  );
}
