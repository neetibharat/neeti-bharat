'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/base/button/button';
import { useLazyGetPaymentLinkQuery } from '@/lib/api/billing-api';

/**
 * Opens the payment provider's own page for the subscription, where a failed charge can be paid or the card changed.
 * The tab is opened first, inside the click, because a browser blocks one opened after waiting for an answer.
 */
export function PaymentLinkButton() {
  const t = useTranslations('billing.paymentLink');
  const [load, { isFetching }] = useLazyGetPaymentLinkQuery();
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    const { data } = await load();
    if (data?.url && tab) {
      tab.location.href = data.url;
      return;
    }
    tab?.close();
    if (data?.url) window.open(data.url, '_blank', 'noopener,noreferrer');
    else setFailed(true);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <Button size="sm" isLoading={isFetching} onPress={open}>
        {t('action')}
      </Button>
      {failed && (
        <span role="alert" className="text-label">
          {t('unavailable')}
        </span>
      )}
    </span>
  );
}
