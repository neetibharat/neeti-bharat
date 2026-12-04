'use client';

import { IconLock, IconMail } from '@tabler/icons-react';
import type { AuthProvidersResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Input } from '@/components/base/input/input';
import { Link, useRouter } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { SocialButtons } from './social-buttons';

function usePasswordSignIn() {
  const t = useTranslations('auth.signIn');
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(email: string, password: string) {
    setPending(true);
    setError(null);
    const { error: failure } = await authClient.signIn.email({ email, password });
    if (!failure) {
      router.replace('/');
      return router.refresh();
    }
    setPending(false);
    if (failure.status === 401) return setError(t('wrongPassword'));
    setError(errorMessage({ code: failure.status === 429 ? 'RATE_LIMITED' : 'INTERNAL' }));
  }

  return { pending, error, submit };
}

export interface PasswordSignInProps {
  providers: AuthProvidersResponse;
  onUseLink: () => void;
}

interface CredentialFieldsProps {
  email: string;
  password: string;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
}

function CredentialFields({ email, password, onEmail, onPassword }: CredentialFieldsProps) {
  const t = useTranslations('auth.signIn');
  return (
    <>
      <Input
        type="email"
        label={t('emailLabel')}
        placeholder={t('emailPlaceholder')}
        iconLeading={IconMail}
        value={email}
        onChange={onEmail}
        autoComplete="username"
        isRequired
        autoFocus
      />
      <Input
        type="password"
        label={t('passwordLabel')}
        iconLeading={IconLock}
        value={password}
        onChange={onPassword}
        autoComplete="current-password"
        isRequired
      />
    </>
  );
}

/** Email and password, for a person who already has an account and has set a password. */
export function PasswordSignIn({ providers, onUseLink }: PasswordSignInProps) {
  const t = useTranslations('auth.signIn');
  const { pending, error, submit } = usePasswordSignIn();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(email, password);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <CredentialFields
          email={email}
          password={password}
          onEmail={setEmail}
          onPassword={setPassword}
        />
        <Link href="/forgot-password" className="self-end text-label text-brand hover:underline">
          {t('forgot')}
        </Link>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" size="lg" isLoading={pending}>
          {t('passwordSubmit')}
        </Button>
      </form>
      <Button color="tertiary" onPress={onUseLink}>
        {t('useLink')}
      </Button>
      <SocialButtons providers={providers} />
    </div>
  );
}
