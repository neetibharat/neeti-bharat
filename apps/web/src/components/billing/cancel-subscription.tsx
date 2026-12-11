'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { useCancelSubscriptionMutation } from '@/lib/api/billing-api';

/**
 * Stops the next charge. The dialog says until when access goes on, and shows the error itself if the provider
 * refuses: it stays open when the mutation comes back with one.
 */
export function CancelSubscription({ periodEndsAt }: { periodEndsAt: string | null }) {
  const t = useTranslations('billing.subscription.cancel');
  const format = useFormatter();
  const [cancel] = useCancelSubscriptionMutation();
  const date = periodEndsAt ? format.dateTime(new Date(periodEndsAt), { dateStyle: 'long' }) : null;

  return (
    <ConfirmDialog
      trigger={<Button color="secondary">{t('action')}</Button>}
      title={t('title')}
      description={date ? t('body', { date }) : t('bodyNoDate')}
      confirmLabel={t('confirm')}
      onConfirm={() => cancel()}
    />
  );
}
