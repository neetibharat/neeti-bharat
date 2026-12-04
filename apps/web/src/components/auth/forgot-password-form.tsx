'use client';

import { IconMail } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Input } from '@/components/base/input/input';
import { Link } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

function useLinkRequest() {
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request(email: string) {
    setPending(true);
    setError(null);
    const { error: failure } = await authClient.requestPasswordReset({
      email,
      redirectTo: `/${locale}/reset-password`,
    });
    setPending(false);
    if (failure)
      return setError(errorMessage({ code: failure.status === 429 ? 'RATE_LIMITED' : 'INTERNAL' }));
    setSent(true);
  }

  return { pending, sent, error, request };
}

/** Asks for the email that lets a person set a password or choose a new one. It never says whether the address has an account. */
export function ForgotPasswordForm() {
  const t = useTranslations('auth.forgot');
  const { pending, sent, error, request } = useLinkRequest();
  const [email, setEmail] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    void request(email);
  }

  return (
    <div className="flex flex-col gap-4">
      {sent ? (
        <Alert tone="success" title={t('sentTitle')}>
          {t('sentBody', { email })}
        </Alert>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input
            type="email"
            label={t('emailLabel')}
            placeholder={t('emailPlaceholder')}
            iconLeading={IconMail}
            value={email}
            onChange={setEmail}
            isRequired
            autoFocus
          />
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" isLoading={pending}>
            {t('submit')}
          </Button>
        </form>
      )}
      <Link href="/sign-in" className="text-center text-label text-brand hover:underline">
        {t('back')}
      </Link>
    </div>
  );
}
