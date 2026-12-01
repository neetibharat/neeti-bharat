'use client';

import type {
  ControlResponse,
  EvidenceListResponse,
  ProofOverviewResponse,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Badge } from '@/components/base/badge/badge';
import { EditControlButton } from '@/components/frameworks/edit-control-button';
import { Card } from '@/components/base/card/card';
import { PageHeader } from '@/components/base/page-header/page-header';
import { Loading } from '@/components/base/loading/loading';
import { Tabs, type TabItem } from '@/components/base/tabs/tabs';
import { ArchivedRequirements } from '@/components/proof/archived-requirements';
import { useCan } from '@/components/providers/user-provider';
import { useGetControlQuery } from '@/lib/api/control-edit-api';
import { useGetEvidenceQuery, useGetProofOverviewQuery } from '@/lib/api/evidence-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { NO_FILTERS, toProofQuery } from '@/lib/proof-query';
import { AddRequirementButton } from './add-requirement-button';
import { GeneralProof } from './general-proof';
import { Breadcrumb } from '@/components/base/breadcrumb/breadcrumb';
import { ProofList } from './proof-list';
import { ControlPolicies, ControlProgress } from './control-overview';

type TabId = 'requirements' | 'other' | 'archived';

/** The breadcrumb and title: the control is named and labelled, so it is not mistaken for one of its requirements. */
function Header({ controlId, control }: { controlId: string; control: ControlResponse }) {
  const tPage = useTranslations('proofPage');
  const { canEdit } = useCan();
  const title = control.title;

  return (
    <>
      <Breadcrumb crumbs={[{ label: tPage('back'), href: '/proof' }, { label: title }]} />
      <PageHeader
        title={title}
        description={control.description}
        actions={
          <div className="flex items-center gap-3">
            <Badge>{control.requirementId}</Badge>
            {canEdit && <EditControlButton control={control} />}
            {canEdit && <AddRequirementButton controlId={controlId} />}
          </div>
        }
      />
    </>
  );
}

function useControlTabs(props: {
  controlId: string;
  proof: ProofOverviewResponse;
  evidence: EvidenceListResponse | undefined;
  onPage: (page: number) => void;
}): TabItem<TabId>[] {
  const t = useTranslations('proofPage.control.tabs');
  const { controlId, proof, evidence, onPage } = props;
  const tabs: TabItem<TabId>[] = [
    {
      id: 'requirements',
      label: t('requirements', { count: proof.counts.all }),
      content: <ProofList data={proof} onPage={onPage} />,
    },
    {
      id: 'other',
      label: t('other', { count: evidence?.other.length ?? 0 }),
      content: <GeneralProof controlId={controlId} proof={evidence?.other ?? []} />,
    },
  ];
  if (evidence && evidence.archived.length > 0) {
    tabs.push({
      id: 'archived',
      label: t('archived', { count: evidence.archived.length }),
      content: (
        <Card>
          <ArchivedRequirements requirements={evidence.archived} />
        </Card>
      ),
    });
  }
  return tabs;
}

/**
 * One control's proof on a page of its own: its name as the title, a way back to all proof, and tabs for its
 * requirements, the proof that is not for any requirement, and the requirements that were archived.
 */
export function ControlProofPage({ controlId }: { controlId: string }) {
  const errorMessage = useErrorMessage();
  const [page, setPage] = useState(1);
  const proof = useGetProofOverviewQuery(
    toProofQuery({ filters: NO_FILTERS, tab: 'all', page, controlId }),
  );
  const t = useTranslations('proofPage.control');
  const evidence = useGetEvidenceQuery(controlId);
  const control = useGetControlQuery(controlId);
  const tabs = useControlTabs({
    controlId,
    proof: proof.data ?? EMPTY,
    evidence: evidence.data,
    onPage: setPage,
  });

  if (proof.error) return <Alert tone="error">{errorMessage(proof.error)}</Alert>;
  if (control.error) return <Alert tone="error">{errorMessage(control.error)}</Alert>;
  if (!proof.data || !control.data) return <Loading />;

  return (
    <>
      <Header controlId={controlId} control={control.data} />
      <div className="flex flex-col gap-4">
        <div className="grid items-stretch gap-4 md:grid-cols-2">
          <ControlProgress control={control.data} />
          <ControlPolicies control={control.data} />
        </div>
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-subtitle font-semibold text-fg">{t('proofTitle')}</h2>
            <p className="text-label text-fg-muted">{t('proofDescription')}</p>
          </div>
          <Tabs tabs={tabs} />
        </section>
      </div>
    </>
  );
}

const EMPTY: ProofOverviewResponse = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 25,
  counts: { all: 0, overdue: 0, missing: 0, draft: 0, due: 0, provided: 0, approved: 0 },
  rules: [],
  control: null,
};
