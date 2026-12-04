import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { requireLocale } from '@/i18n/require-locale';

interface ResetPasswordPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; error?: string }>;
}

/** Where the link in the password email lands. Better Auth adds `?token=`, or `?error=` when the link is old. */
export default async function ResetPasswordPage({ params, searchParams }: ResetPasswordPageProps) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations('auth.reset');
  const { token, error } = await searchParams;

  return (
    <AuthCard title={t('title')} description={t('description')}>
      <ResetPasswordForm token={error ? undefined : token} />
    </AuthCard>
  );
}
