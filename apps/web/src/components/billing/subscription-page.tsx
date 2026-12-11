'use client';

import type { BillingPlanSummary, BillingSummary } from '@neeti-bharat/shared';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Badge } from '@/components/base/badge/badge';
import { Card } from '@/components/base/card/card';
import { Loading } from '@/components/base/loading/loading';
import { PageHeader } from '@/components/base/page-header/page-header';
import { ProgressBar } from '@/components/base/progress-bar/progress-bar';
import { useCan } from '@/components/providers/user-provider';
import { useGetBillingQuery } from '@/lib/api/billing-api';
import { formatPlanPrice } from '@/lib/billing';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { bytesToMb } from '@/lib/plan';
import { subscriptionBadge, usagePercent, usageTone } from '@/lib/subscription';
import { AccessCard } from './access-card';
import { CancelSubscription } from './cancel-subscription';
import { PaymentLinkButton } from './payment-link-button';
import { InvoicesCard } from './invoices-card';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-line/70 py-3 last:border-b-0">
      <dt className="text-body text-fg-muted">{label}</dt>
      <dd className="text-body font-medium text-fg">{value}</dd>
    </div>
  );
}

interface UsageProps {
  label: string;
  used: number;
  usedText: string;
  limit: number | null;
  limitText: string;
  noLimitText: string;
}

/** A bar when the plan sets a limit; a plain line saying so when it does not. */
function Usage({ label, used, usedText, limit, limitText, noLimitText }: UsageProps) {
  const percent = usagePercent(used, limit);
  if (percent === null) return <Row label={label} value={noLimitText} />;

  return (
    <div className="py-3">
      <ProgressBar
        label={label}
        value={percent}
        valueText={`${usedText} · ${limitText}`}
        tone={usageTone(percent)}
      />
    </div>
  );
}

function PlanUsage({ billing, plan }: { billing: BillingSummary; plan: BillingPlanSummary }) {
  const t = useTranslations('billing.subscription.usage');
  const format = useFormatter();
  const usedMb = bytesToMb(billing.storageUsedBytes);
  const used = format.number(usedMb, { maximumFractionDigits: 1 });

  return (
    <div className="mt-2 divide-y divide-line/70">
      <Usage
        label={t('members')}
        used={billing.seatsUsed}
        usedText={t('membersUsed', { used: billing.seatsUsed })}
        limit={plan.seatLimit}
        limitText={t('membersLimit', { limit: plan.seatLimit ?? 0 })}
        noLimitText={t('membersUnlimited', { used: billing.seatsUsed })}
      />
      <Usage
        label={t('organizations')}
        used={billing.organizationsUsed}
        usedText={t('organizationsUsed', { used: billing.organizationsUsed })}
        limit={plan.organizationLimit}
        limitText={t('organizationsLimit', { limit: plan.organizationLimit ?? 0 })}
        noLimitText={t('organizationsUnlimited', { used: billing.organizationsUsed })}
      />
      <Usage
        label={t('storage')}
        used={usedMb}
        usedText={t('storageUsed', { used })}
        limit={plan.storageLimitMb}
        limitText={t('storageLimit', { limit: format.number(plan.storageLimitMb ?? 0) })}
        noLimitText={t('storageUnlimited', { used })}
      />
    </div>
  );
}

function PlanCard({ billing, plan }: { billing: BillingSummary; plan: BillingPlanSummary }) {
  const t = useTranslations('billing.subscription');
  const locale = useLocale();
  const format = useFormatter();
  const badge = subscriptionBadge(billing);
  const endDate = billing.periodEndsAt
    ? format.dateTime(new Date(billing.periodEndsAt), { dateStyle: 'long' })
    : null;
  const badgeText =
    badge.key === 'cancels' && endDate
      ? t('state.cancelsOn', { date: endDate })
      : t(`state.${badge.key}`);

  return (
    <Card
      title={plan.name}
      description={
        plan.amountMinor > 0
          ? `${formatPlanPrice(plan, locale)} · ${t(`interval.${plan.interval}`)}${
              plan.taxPercent > 0 ? `, ${t('gst', { percent: plan.taxPercent })}` : ''
            }`
          : undefined
      }
      actions={<Badge color={badge.color}>{badgeText}</Badge>}
    >
      <PlanUsage billing={billing} plan={plan} />
    </Card>
  );
}

function PeriodCard({ billing }: { billing: BillingSummary }) {
  const t = useTranslations('billing.subscription.period');
  const format = useFormatter();
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'long' });
  if (!billing.trialEndsAt && !billing.periodEndsAt) return null;

  return (
    <Card title={t('title')}>
      <dl>
        {billing.trialEndsAt && <Row label={t('trialEnds')} value={date(billing.trialEndsAt)} />}
        {billing.periodEndsAt && (
          <Row
            label={t(billing.cancelsAtPeriodEnd ? 'accessEnds' : 'nextCharge')}
            value={date(billing.periodEndsAt)}
          />
        )}
      </dl>
    </Card>
  );
}

/** What a cancelled subscription means for the people using it: nothing changes until the paid period is over. */
function CancelledNotice({ periodEndsAt }: { periodEndsAt: string | null }) {
  const t = useTranslations('billing.subscription.cancelled');
  const format = useFormatter();
  const date = periodEndsAt ? format.dateTime(new Date(periodEndsAt), { dateStyle: 'long' }) : null;

  return (
    <Alert tone="info" title={t('title')}>
      {date ? t('body', { date }) : t('bodyNoDate')}
    </Alert>
  );
}

function SubscriptionBody({ billing }: { billing: BillingSummary }) {
  const t = useTranslations('billing.subscription');
  const { isAdmin } = useCan();

  return (
    <div className="flex flex-col gap-5">
      {billing.cancelsAtPeriodEnd && <CancelledNotice periodEndsAt={billing.periodEndsAt} />}
      {billing.plan ? (
        <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          <PlanCard billing={billing} plan={billing.plan} />
          <AccessCard plan={billing.plan} />
          <PeriodCard billing={billing} />
        </div>
      ) : (
        <Alert>{t('noPlan')}</Alert>
      )}
      {isAdmin ? <InvoicesCard /> : <Alert>{t('askAdmin')}</Alert>}
    </div>
  );
}

/** What an admin can do about the subscription: pay a failed charge, or stop the next one. */
function AdminActions({ billing }: { billing: BillingSummary }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {billing.state === 'past_due' && <PaymentLinkButton />}
      {billing.canCancel && <CancelSubscription periodEndsAt={billing.periodEndsAt} />}
    </div>
  );
}

/** The plan this organisation is on: how it stands, what it unlocks, what has been used and charged. Open to every role. */
export function SubscriptionPage() {
  const t = useTranslations('billing.subscription');
  const { isAdmin } = useCan();
  const errorMessage = useErrorMessage();
  const { data, error } = useGetBillingQuery();

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={isAdmin && data.enabled ? <AdminActions billing={data} /> : undefined}
      />
      {data.enabled ? <SubscriptionBody billing={data} /> : <Alert>{t('notEnabled')}</Alert>}
    </>
  );
}
