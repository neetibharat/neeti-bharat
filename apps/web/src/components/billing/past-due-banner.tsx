import { getTranslations } from 'next-intl/server';
import { Alert } from '@/components/base/alert/alert';
import { Link } from '@/i18n/navigation';
import { PaymentLinkButton } from './payment-link-button';

/** A charge failed and the provider is retrying. Everything still works; an admin can fix the payment method. */
export async function PastDueBanner({ isAdmin }: { isAdmin: boolean }) {
  const t = await getTranslations('billing.pastDue');
  return (
    <Alert tone="error" className="mb-6 rounded-none border-x-0 border-t-0 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span>
          {t(isAdmin ? 'admin' : 'member')}{' '}
          <Link href="/subscription" className="font-semibold underline">
            {t('action')}
          </Link>
        </span>
        {isAdmin && <PaymentLinkButton />}
      </div>
    </Alert>
  );
}
