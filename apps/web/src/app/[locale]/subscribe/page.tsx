import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandMark } from '@/components/base/brand-mark/brand-mark';
import { SubscribePage } from '@/components/billing/subscribe-page';
import { requireLocale } from '@/i18n/require-locale';

interface SubscribeRouteProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ plan?: string }>;
}

/** Where a buyer picks a plan and pays. No account is needed: signing in comes after the payment. */
export default async function SubscribeRoute({ params, searchParams }: SubscribeRouteProps) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  const [{ plan }, t, tMeta] = await Promise.all([
    searchParams,
    getTranslations('billing.subscribe'),
    getTranslations('meta'),
  ]);

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-4 py-10">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <span className="text-body font-semibold">{tMeta('title')}</span>
        </div>
        <h1 className="text-hero font-medium tracking-tight text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('description')}</p>
      </div>
      <SubscribePage initialPlan={plan} />
    </main>
  );
}
