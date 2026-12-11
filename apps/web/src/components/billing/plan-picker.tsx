'use client';

import type { BillingPlanSummary } from '@neeti-bharat/shared';
import { IconBuilding, IconCheck, IconDatabase, IconUsers, type Icon } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { Radio, RadioGroup } from 'react-aria-components';
import { Badge } from '@/components/base/badge/badge';
import { formatPlanPrice } from '@/lib/billing';
import { planLimitRows, type PlanLimitRow } from '@/lib/plan-card';
import { cx } from '@/lib/utils/cx';

export interface PlanPickerProps {
  plans: BillingPlanSummary[];
  selectedKey: string | undefined;
  onSelect: (key: string) => void;
}

const LIMIT_ICON: Record<PlanLimitRow['id'], Icon> = {
  seats: IconUsers,
  organizations: IconBuilding,
  storage: IconDatabase,
};

function PlanPrice({ plan }: { plan: BillingPlanSummary }) {
  const t = useTranslations('billing.plan');
  const locale = useLocale();

  return (
    <div>
      <p className="text-hero font-medium tracking-tight text-fg tabular-nums">
        {formatPlanPrice(plan, locale)}
      </p>
      <p className="text-label text-fg-muted">
        {t(`interval.${plan.interval}`)}
        {plan.taxPercent > 0 && ` ${t('gst', { percent: plan.taxPercent })}`}
      </p>
    </div>
  );
}

/** A small heading over a group of rows in a card. */
function GroupLabel({ children }: { children: string }) {
  return (
    <p className="text-caption font-semibold tracking-wide text-fg-subtle uppercase">{children}</p>
  );
}

function Limits({ plan }: { plan: BillingPlanSummary }) {
  const t = useTranslations('billing.plan');

  return (
    <div className="flex flex-col gap-2">
      <GroupLabel>{t('limitsLabel')}</GroupLabel>
      <ul className="flex flex-col gap-2 text-body text-fg">
        {planLimitRows(plan, (key, count) => t(key, { count })).map((row) => {
          const RowIcon = LIMIT_ICON[row.id];
          return (
            <li key={row.id} className="flex items-center gap-2.5">
              <RowIcon aria-hidden className="size-4 shrink-0 text-fg-subtle" />
              {row.text}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2 text-body text-fg-muted">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <IconCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** What the plan adds over the one below it, what it unlocks, and its limits last. Nothing is listed twice. */
function PlanContents({ plan }: { plan: BillingPlanSummary }) {
  const t = useTranslations('billing.plan');
  const tFeatures = useTranslations('billing.features');
  // What the plan includes reads as one list: its own highlights, then the features it unlocks.
  const included = [...plan.highlights, ...plan.features.map((feature) => tFeatures(feature))];

  return (
    <div className="flex flex-col gap-5">
      {plan.includesPlanName && (
        <p className="text-body font-semibold text-fg">
          {t('includes', { plan: plan.includesPlanName })}
        </p>
      )}
      {included.length > 0 && <CheckList items={included} />}
      <Limits plan={plan} />
    </div>
  );
}

/** Lights up when the plan is chosen: a filled check where an empty ring sits otherwise. */
function ChoiceMark() {
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-6 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line-strong ring-inset',
        'group-data-[selected]:bg-brand group-data-[selected]:ring-brand',
      )}
    >
      <IconCheck className="hidden size-3.5 text-on-brand group-data-[selected]:block" />
    </span>
  );
}

function PlanCard({ plan }: { plan: BillingPlanSummary }) {
  const t = useTranslations('billing.plan');

  return (
    <Radio
      value={plan.key}
      className={cx(
        'group flex h-full cursor-pointer flex-col gap-5 rounded-card border border-line/70 bg-surface p-6 shadow-card',
        'data-[hovered]:border-line-strong data-[focus-visible]:focus-ring',
        'data-[selected]:border-brand data-[selected]:ring-2 data-[selected]:ring-brand',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-subtitle font-semibold text-fg">{plan.name}</h3>
        <span className="flex items-center gap-2">
          {plan.trialDays > 0 && (
            <Badge color="brand">{t('trial', { days: plan.trialDays })}</Badge>
          )}
          <ChoiceMark />
        </span>
      </div>
      <PlanPrice plan={plan} />
      <hr className="border-line" />
      <PlanContents plan={plan} />
    </Radio>
  );
}

/** The plans on offer side by side; the buyer picks one. It is a radio group, so the arrow keys move between plans. */
export function PlanPicker({ plans, selectedKey, onSelect }: PlanPickerProps) {
  const t = useTranslations('billing.plan');

  return (
    <RadioGroup
      aria-label={t('pickerLabel')}
      value={selectedKey ?? null}
      onChange={onSelect}
      className="grid gap-4 lg:grid-cols-3"
    >
      {plans.map((plan) => (
        <PlanCard key={plan.key} plan={plan} />
      ))}
    </RadioGroup>
  );
}
