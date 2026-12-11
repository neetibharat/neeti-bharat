import { setRequestLocale } from 'next-intl/server';
import { SubscriptionPage } from '@/components/billing/subscription-page';
import { requireLocale } from '@/i18n/require-locale';

/** Every role can see the plan. What only admins may do is decided on the page and by the API. */
export default async function SubscriptionRoute({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);

  return <SubscriptionPage />;
}
