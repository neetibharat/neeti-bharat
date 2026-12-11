'use client';

import { useTranslations } from 'next-intl';
import { useCan, useHasFeature } from '@/components/providers/user-provider';
import { Alert } from '@/components/base/alert/alert';
import { PageHeader } from '@/components/base/page-header/page-header';
import { Loading } from '@/components/base/loading/loading';
import { DASHBOARD_BREACHES, useGetBreachesQuery } from '@/lib/api/breaches-api';
import { useGetFrameworksQuery, useGetPoliciesQuery } from '@/lib/api/frameworks-api';
import { useGetProofOverviewQuery } from '@/lib/api/evidence-api';
import { useGetRequestAttentionQuery } from '@/lib/api/requests-api';
import { dashboardAttention, overall } from '@/lib/dashboard-stats';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { statusCounts } from '@/lib/policy-stats';
import { AttentionCard } from './attention-card';
import { GettingStartedCard } from './getting-started-card';
import { FrameworksCard } from './frameworks-card';
import { ReadinessHero } from './readiness-hero';
import { RecentActivityCard } from './recent-activity-card';
import { TeamLoadCard } from './team-load-card';
import { WorkPreview } from './work-preview';

/** Where the company stands today: readiness, what needs attention, and what is waiting on you. */
export function DashboardPage() {
  const t = useTranslations('home');
  const { isAdmin, canEdit } = useCan();

  return (
    <>
      <PageHeader title={t('heading')} description={t('tagline')} />
      <div className="flex flex-col gap-5">
        {canEdit && <GettingStartedCard />}
        <TopRow />
        <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <FrameworksRow />
          <WorkPreview />
        </div>
        {isAdmin && (
          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            <TeamLoadCard />
            <RecentActivityCard />
          </div>
        )}
      </div>
    </>
  );
}

function TopRowLoading() {
  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <Loading className="h-64" />
      <Loading className="h-64" />
    </div>
  );
}

/** How ready the company is, next to what most needs someone. */
function TopRow() {
  const errorMessage = useErrorMessage();
  const frameworks = useGetFrameworksQuery();
  const policies = useGetPoliciesQuery();
  // The five most overdue items for the attention list; the counts in the answer cover all proof.
  const proof = useGetProofOverviewQuery({ tab: 'overdue', limit: 5 });
  const error = frameworks.error ?? policies.error ?? proof.error;

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!frameworks.data || !policies.data || !proof.data) return <TopRowLoading />;
  const counts = statusCounts(policies.data.policies);
  const total = counts.approved + counts.in_review + counts.draft;

  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <ReadinessHero
        overall={overall(frameworks.data.frameworks)}
        frameworkCount={frameworks.data.frameworks.length}
        policies={{ approved: counts.approved, total }}
        proof={{
          total: proof.data.counts.all,
          provided: proof.data.counts.provided,
          overdue: proof.data.counts.overdue,
        }}
      />
      <AttentionPanel />
    </div>
  );
}

/** Open breaches for the attention list. A plan without the breach workflow never asks for them. */
function useBreachItems() {
  const allowed = useHasFeature('breach_workflow');
  const query = useGetBreachesQuery(DASHBOARD_BREACHES, { skip: !allowed });
  return {
    error: query.error,
    ready: !allowed || Boolean(query.data),
    items: query.data?.items ?? [],
  };
}

/** What needs attention, once everything it is worked out from has loaded. The queries are shared with the rest of the page. */
function useAttentionItems() {
  const policies = useGetPoliciesQuery();
  const proof = useGetProofOverviewQuery({ tab: 'overdue', limit: 5 });
  const breaches = useBreachItems();
  const requests = useGetRequestAttentionQuery();
  const error = policies.error ?? proof.error ?? breaches.error ?? requests.error;
  if (!policies.data || !proof.data || !requests.data || !breaches.ready) return { error };

  const items = dashboardAttention(
    policies.data.policies,
    proof.data.items,
    new Date(),
    breaches.items,
    requests.data.items,
  );
  return { error, items };
}

/** What needs attention: open breaches first, then late proof and requests, then policies. */
function AttentionPanel() {
  const errorMessage = useErrorMessage();
  const { error, items } = useAttentionItems();

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  return items ? <AttentionCard items={items} /> : <Loading className="h-64" />;
}

function FrameworksRow() {
  const { data } = useGetFrameworksQuery();
  return data ? <FrameworksCard frameworks={data.frameworks} /> : <Loading className="h-56" />;
}
