'use client';

import { IconLock } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Card } from '@/components/base/card/card';
import { Loading } from '@/components/base/loading/loading';
import { Spinner } from '@/components/base/spinner/spinner';
import {
  useGetBillingPlansQuery,
  useGetBillingQuery,
  useSubscribeMutation,
} from '@/lib/api/billing-api';
import { preselectedPlan } from '@/lib/billing';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { CheckoutDismissedError, openCheckout } from '@/lib/payments/checkout';
import { PlanCheckoutBar } from './plan-checkout-bar';
import { PlanPicker } from './plan-picker';

const POLL_MS = 2000;

/** After paying, waits for the provider's confirmation and then reloads into the unlocked app. */
function useReloadWhenUnlocked(paid: boolean) {
  const { data } = useGetBillingQuery(undefined, { pollingInterval: POLL_MS, skip: !paid });
  useEffect(() => {
    if (paid && data && data.state !== 'locked') window.location.reload();
  }, [paid, data]);
}

/** Opens checkout for the organisation. A closed window is not an error: the admin changed their mind. */
function usePay(planKey: string | undefined, buyer: { email: string; name: string }) {
  const errorMessage = useErrorMessage();
  const [subscribe, { isLoading, error }] = useSubscribeMutation();
  const [paid, setPaid] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useReloadWhenUnlocked(paid);

  async function pay() {
    if (!planKey) return;
    setProblem(null);
    const result = await subscribe({ planKey });
    if (!result.data) return;
    try {
      await openCheckout(result.data, buyer);
      setPaid(true);
    } catch (failure) {
      if (!(failure instanceof CheckoutDismissedError)) setProblem(errorMessage(failure));
    }
  }

  return { pay, paid, isLoading, problem: problem ?? (error ? errorMessage(error) : null) };
}

function AdminChoice({ email, name }: { email: string; name: string }) {
  const t = useTranslations('billing.locked');
  const { data: plans } = useGetBillingPlansQuery();
  const [chosen, setChosen] = useState<string>();
  const planKey = plans ? preselectedPlan(plans.plans, chosen) : undefined;
  const { pay, paid, isLoading, problem } = usePay(planKey, { email, name });

  if (!plans) return <Loading />;
  if (paid) {
    return (
      <div className="flex items-center gap-3 text-body text-fg-muted">
        <Spinner className="size-5" /> {t('confirming')}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PlanPicker
        plans={plans.plans}
        offer={plans.offer}
        selectedKey={planKey}
        onSelect={setChosen}
      />
      {problem && <Alert tone="error">{problem}</Alert>}
      <PlanCheckoutBar
        plan={plans.plans.find((plan) => plan.key === planKey)}
        offer={plans.offer}
        isLoading={isLoading}
        onPress={() => void pay()}
      />
    </div>
  );
}

/** Shown instead of the app when the organisation has no paid plan. Its data is kept; nothing is erased. */
export function LockedScreen({
  isAdmin,
  email,
  name,
}: {
  isAdmin: boolean;
  email: string;
  name: string;
}) {
  const t = useTranslations('billing.locked');

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-6 px-4 py-10">
      <Card>
        <header className="mb-6 flex items-start gap-4">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"
          >
            <IconLock className="size-5" />
          </span>
          <div>
            <h1 className="text-hero font-medium tracking-tight text-fg">{t('title')}</h1>
            <p className="mt-1 text-body text-fg-muted">
              {t(isAdmin ? 'adminBody' : 'memberBody')}
            </p>
          </div>
        </header>
        {isAdmin && <AdminChoice email={email} name={name} />}
      </Card>
    </main>
  );
}
