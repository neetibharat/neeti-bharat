import { setRequestLocale } from 'next-intl/server';
import { AttributionCapture } from '@/components/auth/attribution-capture';
import { AuthCard } from '@/components/auth/auth-card';
import { SignInForm } from '@/components/auth/sign-in-form';
import { redirect } from '@/i18n/navigation';
import { requireLocale } from '@/i18n/require-locale';
import { signInErrorCode } from '@/lib/sign-in-error';
import { getAuthProviders, getCurrentUser, isBillingEnabled } from '@/lib/server-session';

interface SignInPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}

export default async function SignInPage({ params, searchParams }: SignInPageProps) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  if (await getCurrentUser()) return redirect({ href: '/', locale });
  const [providers, billingEnabled, { error }] = await Promise.all([
    getAuthProviders(),
    isBillingEnabled(),
    searchParams,
  ]);

  return (
    <AuthCard>
      <AttributionCapture />
      <SignInForm
        providers={providers}
        initialError={signInErrorCode(error)}
        billingEnabled={billingEnabled}
      />
    </AuthCard>
  );
}
