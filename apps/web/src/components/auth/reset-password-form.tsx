'use client';

import { IconLock } from '@tabler/icons-react';
import { PASSWORD_MIN_LENGTH } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Input } from '@/components/base/input/input';
import { Link } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

type Outcome = 'idle' | 'done' | 'expired';

function useChoosePassword(token: string) {
  const errorMessage = useErrorMessage();
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const [error, setError] = useState<string | null>(null);

  async function choose(newPassword: string) {
    setPending(true);
    setError(null);
    const { error: failure } = await authClient.resetPassword({ newPassword, token });
    setPending(false);
    if (!failure) return setOutcome('done');
    if (failure.status === 400) return setOutcome('expired');
    setError(errorMessage({ code: failure.status === 429 ? 'RATE_LIMITED' : 'INTERNAL' }));
  }

  return { pending, outcome, error, choose };
}

/** The link in the email is used once and runs out, so a used or old one is sent back to ask for another. */
function Expired() {
  const t = useTranslations('auth.reset');
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="error" title={t('expiredTitle')}>
        {t('expiredBody')}
      </Alert>
      <Link href="/forgot-password" className="text-center text-label text-brand hover:underline">
        {t('askAgain')}
      </Link>
    </div>
  );
}

function Done() {
  const t = useTranslations('auth.reset');
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="success" title={t('doneTitle')}>
        {t('doneBody')}
      </Alert>
      <Link href="/sign-in" className="text-center text-label text-brand hover:underline">
        {t('toSignIn')}
      </Link>
    </div>
  );
}

interface NewPasswordFormProps {
  pending: boolean;
  error: string | null;
  onChoose: (password: string) => void;
}

/** What is wrong with the two fields so far. A field left empty is not yet wrong. */
const passwordProblems = (password: string, again: string) => ({
  tooShort: password.length > 0 && password.length < PASSWORD_MIN_LENGTH,
  mismatch: again.length > 0 && again !== password,
});

/** Two fields for the new password. The length is checked here as well as by the API, so a short one is not sent. */
function NewPasswordForm({ pending, error, onChoose }: NewPasswordFormProps) {
  const t = useTranslations('auth.reset');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { tooShort, mismatch } = passwordProblems(password, again);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!tooShort && !mismatch) onChoose(password);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Input
        type="password"
        label={t('newLabel')}
        hint={t('hint', { min: PASSWORD_MIN_LENGTH })}
        error={tooShort ? t('tooShort', { min: PASSWORD_MIN_LENGTH }) : undefined}
        iconLeading={IconLock}
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        isRequired
        autoFocus
      />
      <Input
        type="password"
        label={t('againLabel')}
        error={mismatch ? t('mismatch') : undefined}
        iconLeading={IconLock}
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        isRequired
      />
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" size="lg" isLoading={pending}>
        {t('submit')}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token?: string }) {
  const { pending, outcome, error, choose } = useChoosePassword(token ?? '');
  if (!token || outcome === 'expired') return <Expired />;
  if (outcome === 'done') return <Done />;
  return <NewPasswordForm pending={pending} error={error} onChoose={(next) => void choose(next)} />;
}
