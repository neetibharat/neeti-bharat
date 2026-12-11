'use client';

import type { PlanFeature } from '@neeti-bharat/shared';
import { IconLock } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Card } from '@/components/base/card/card';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { useCurrentUser, useHasFeature } from '@/components/providers/user-provider';
import { Link } from '@/i18n/navigation';

/** Shows its page when the plan unlocks the feature; otherwise says so, and points an admin to the billing page. */
export function PlanGate({ feature, children }: { feature: PlanFeature; children: ReactNode }) {
  const t = useTranslations('billing.gate');
  const allowed = useHasFeature(feature);
  const isAdmin = useCurrentUser()?.role === 'admin';
  if (allowed) return children;

  return (
    <Card variant="dashed">
      <EmptyState
        icon={IconLock}
        title={t('title')}
        description={t(isAdmin ? 'bodyAdmin' : 'bodyMember', { feature: t(`features.${feature}`) })}
        action={
          isAdmin ? (
            <Link href="/subscription" className="text-body font-semibold text-brand underline">
              {t('action')}
            </Link>
          ) : undefined
        }
      />
    </Card>
  );
}
