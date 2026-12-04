import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { LearnPage } from '@/components/learn/learn-page';
import { requireLocale } from '@/i18n/require-locale';

interface LearnRouteProps {
  params: Promise<{ locale: string; organizationId: string; token: string }>;
}

// The link is the key, so search engines have no business with it.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The training a company shares by link. Anyone with the link can open it; no sign-in. */
export default async function LearnRoute({ params }: LearnRouteProps) {
  const { locale, organizationId, token } = await params;
  setRequestLocale(requireLocale(locale));

  return <LearnPage organizationId={organizationId} token={token} />;
}
