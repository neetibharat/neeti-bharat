'use client';

import {
  BILLING_NAME_MAX_LENGTH,
  type BillingOffer,
  type BillingPlanSummary,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Input } from '@/components/base/input/input';
import { Loading } from '@/components/base/loading/loading';
import { Link } from '@/i18n/navigation';
import { useGetBillingPlansQuery, useStartCheckoutMutation } from '@/lib/api/billing-api';
import { isValidGstin, preselectedPlan } from '@/lib/billing';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { CheckoutDismissedError, openCheckout } from '@/lib/payments/checkout';
import { ConfirmingPayment } from './confirming-payment';
import { useContinueLabel } from './plan-checkout-bar';
import { PlanPicker } from './plan-picker';

interface Buyer {
  email: string;
  name: string;
  company: string;
  gstin: string;
}

const EMPTY_BUYER: Buyer = { email: '', name: '', company: '', gstin: '' };

/** Opens checkout for the chosen plan. A closed window is not an error: the buyer simply changed their mind. */
function useBuy(planKey: string | undefined, onPaid: (subscriptionId: string) => void) {
  const errorMessage = useErrorMessage();
  const [start, { isLoading, error }] = useStartCheckoutMutation();
  const [problem, setProblem] = useState<string | null>(null);

  async function buy(buyer: Buyer) {
    if (!planKey) return;
    setProblem(null);
    const result = await start({
      planKey,
      email: buyer.email.trim(),
      name: buyer.name.trim(),
      ...(buyer.company.trim() && { company: buyer.company.trim() }),
      ...(buyer.gstin.trim() && { gstin: buyer.gstin.trim().toUpperCase() }),
    });
    if (!result.data) return;
    try {
      await openCheckout(result.data, { name: buyer.name.trim(), email: buyer.email.trim() });
      onPaid(result.data.subscriptionId);
    } catch (failure) {
      if (!(failure instanceof CheckoutDismissedError)) setProblem(errorMessage(failure));
    }
  }

  return { buy, isLoading, problem: problem ?? (error ? errorMessage(error) : null) };
}

interface BuyerFormProps {
  buyer: Buyer;
  onChange: (change: Partial<Buyer>) => void;
  onSubmit: (event: FormEvent) => void;
  isLoading: boolean;
  canSubmit: boolean;
  /** The plan chosen, so the button can name it and its price. */
  plan: BillingPlanSummary | undefined;
  offer: BillingOffer | null;
}

function IdentityFields({ buyer, onChange }: Pick<BuyerFormProps, 'buyer' | 'onChange'>) {
  const t = useTranslations('billing.subscribe.form');

  return (
    <>
      <Input
        label={t('name')}
        value={buyer.name}
        onChange={(name) => onChange({ name })}
        maxLength={BILLING_NAME_MAX_LENGTH}
        autoComplete="name"
        isRequired
      />
      <Input
        label={t('email')}
        type="email"
        hint={t('emailHint')}
        value={buyer.email}
        onChange={(email) => onChange({ email })}
        autoComplete="email"
        isRequired
      />
    </>
  );
}

function InvoiceFields({ buyer, onChange }: Pick<BuyerFormProps, 'buyer' | 'onChange'>) {
  const t = useTranslations('billing.subscribe.form');

  return (
    <>
      <Input
        label={t('company')}
        value={buyer.company}
        onChange={(company) => onChange({ company })}
        maxLength={BILLING_NAME_MAX_LENGTH}
        autoComplete="organization"
      />
      <Input
        label={t('gstin')}
        hint={t('gstinHint')}
        value={buyer.gstin}
        onChange={(gstin) => onChange({ gstin })}
        error={isValidGstin(buyer.gstin) ? undefined : t('gstinInvalid')}
        maxLength={15}
      />
    </>
  );
}

function BuyerForm({
  buyer,
  onChange,
  onSubmit,
  isLoading,
  canSubmit,
  plan,
  offer,
}: BuyerFormProps) {
  const label = useContinueLabel(plan, offer);

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <IdentityFields buyer={buyer} onChange={onChange} />
      <InvoiceFields buyer={buyer} onChange={onChange} />
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" isLoading={isLoading} isDisabled={!canSubmit}>
          {label}
        </Button>
      </div>
    </form>
  );
}

interface PurchaseProps {
  plans: BillingPlanSummary[];
  offer: BillingOffer | null;
  initialPlan?: string;
}

function Purchase({ plans, offer, initialPlan }: PurchaseProps) {
  const t = useTranslations('billing.subscribe');
  const [chosen, setChosen] = useState(initialPlan);
  const [buyer, setBuyer] = useState(EMPTY_BUYER);
  const [paidSubscription, setPaidSubscription] = useState<string | null>(null);
  const planKey = preselectedPlan(plans, chosen);
  const { buy, isLoading, problem } = useBuy(planKey, setPaidSubscription);

  if (paidSubscription) return <ConfirmingPayment subscriptionId={paidSubscription} />;

  const canSubmit =
    buyer.name.trim() !== '' && buyer.email.trim() !== '' && isValidGstin(buyer.gstin);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void buy(buyer);
  }

  return (
    <div className="flex flex-col gap-8">
      <PlanPicker plans={plans} offer={offer} selectedKey={planKey} onSelect={setChosen} />
      <BuyerForm
        buyer={buyer}
        onChange={(change) => setBuyer({ ...buyer, ...change })}
        onSubmit={onSubmit}
        isLoading={isLoading}
        canSubmit={canSubmit}
        plan={plans.find((plan) => plan.key === planKey)}
        offer={offer}
      />
      {problem && <Alert tone="error">{problem}</Alert>}
      <p className="text-label text-fg-muted">
        {t('haveAccount')}{' '}
        <Link href="/sign-in" className="font-medium text-brand hover:underline">
          {t('signIn')}
        </Link>
      </p>
    </div>
  );
}

/** Pick a plan, say who is buying, pay. The payment provider tells us when it has gone through. */
export function SubscribePage({ initialPlan }: { initialPlan?: string }) {
  const t = useTranslations('billing.subscribe');
  const { data, error } = useGetBillingPlansQuery();
  const errorMessage = useErrorMessage();

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;
  if (!data.enabled || data.plans.length === 0) return <Alert>{t('notAvailable')}</Alert>;
  return <Purchase plans={data.plans} offer={data.offer} initialPlan={initialPlan} />;
}
