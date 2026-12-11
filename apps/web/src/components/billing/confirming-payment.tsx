'use client';

import { IconCircleCheck } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { Spinner } from '@/components/base/spinner/spinner';
import { Link } from '@/i18n/navigation';
import { useGetCheckoutStatusQuery } from '@/lib/api/billing-api';

const POLL_MS = 2000;

/** The provider confirms a payment a moment after the buyer pays. Until it does, sign-in would still be refused. */
export function ConfirmingPayment({ subscriptionId }: { subscriptionId: string }) {
  const t = useTranslations('billing.confirming');
  const { data } = useGetCheckoutStatusQuery(subscriptionId, { pollingInterval: POLL_MS });
  const ready = data?.ready === true;

  return (
    <Card className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
      {ready ? (
        <IconCircleCheck className="size-10 text-success" />
      ) : (
        <Spinner className="size-8 text-fg-subtle" />
      )}
      <h2 className="text-title font-semibold text-fg">{t(ready ? 'doneTitle' : 'waitTitle')}</h2>
      <p className="text-body text-fg-muted">{t(ready ? 'doneBody' : 'waitBody')}</p>
      {ready && (
        <Link href="/sign-in">
          <Button size="lg">{t('signIn')}</Button>
        </Link>
      )}
    </Card>
  );
}
