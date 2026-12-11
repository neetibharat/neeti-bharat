import { redirect } from '@/i18n/navigation';
import { requireLocale } from '@/i18n/require-locale';

/** Billing is now "My subscription", which every role can open. */
export default async function BillingRoute({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params).locale);
  return redirect({ href: '/subscription', locale });
}
