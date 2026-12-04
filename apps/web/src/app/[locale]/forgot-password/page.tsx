import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AuthCard } from '@/components/auth/auth-card';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { redirect } from '@/i18n/navigation';
import { requireLocale } from '@/i18n/require-locale';
import { getCurrentUser } from '@/lib/server-session';

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  if (await getCurrentUser()) return redirect({ href: '/', locale });
  const t = await getTranslations('auth.forgot');

  return (
    <AuthCard title={t('title')} description={t('description')}>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
