'use client';

import { IconSearch, IconUsers } from '@tabler/icons-react';
import {
  ATTEMPT_FILTERS,
  TRAINING_PAGE_SIZE,
  type AttemptCounts,
  type AttemptFilter,
  type AttemptListResponse,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Input } from '@/components/base/input/input';
import { Loading } from '@/components/base/loading/loading';
import { Pagination } from '@/components/base/pagination/pagination';
import { SegmentedControl } from '@/components/base/segmented-control/segmented-control';
import { useGetAttemptsQuery } from '@/lib/api/course-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { AttemptsTable } from './attempts-table';

/** What is chosen: the tab, the search and the page. Changing the tab or the search goes back to page one. */
function useResultsView() {
  const [filter, setFilter] = useState<AttemptFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  return {
    filter,
    search,
    page,
    q: useDebouncedValue(search.trim()),
    setPage,
    setFilter: (next: AttemptFilter) => {
      setFilter(next);
      setPage(1);
    },
    setSearch: (next: string) => {
      setSearch(next);
      setPage(1);
    },
  };
}

/** The tabs, each with how many it holds, and a search by email. */
function ResultsFilters(props: {
  view: ReturnType<typeof useResultsView>;
  counts: AttemptCounts | undefined;
}) {
  const { view, counts } = props;
  const t = useTranslations('training.course.results');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SegmentedControl
        aria-label={t('filter')}
        value={view.filter}
        onChange={view.setFilter}
        options={ATTEMPT_FILTERS.map((id) => ({
          id,
          label: t(`filters.${id}`, { count: counts?.[id] ?? 0 }),
        }))}
      />
      <Input
        aria-label={t('search')}
        placeholder={t('search')}
        iconLeading={IconSearch}
        value={view.search}
        onChange={view.setSearch}
        className="w-full sm:w-64"
      />
    </div>
  );
}

/** The page of runs with its paging, or a note that there are none yet. */
function ResultsBody(props: {
  trainingId: string;
  data: AttemptListResponse;
  view: ReturnType<typeof useResultsView>;
}) {
  const { data, view } = props;
  const t = useTranslations('training.course.results');
  if (data.total === 0) {
    return <EmptyState icon={IconUsers} title={t('emptyTitle')} description={t('emptyBody')} />;
  }

  return (
    <>
      <AttemptsTable trainingId={props.trainingId} attempts={data.attempts} />
      <Pagination
        page={view.page}
        pageSize={data.pageSize}
        total={data.total}
        onPageChange={view.setPage}
      />
    </>
  );
}

/** Everyone who has opened the link: who they are, how far they got and how they did. Open a row for the answers. */
export function CourseResults({ trainingId }: { trainingId: string }) {
  const t = useTranslations('training.course.results');
  const errorMessage = useErrorMessage();
  const view = useResultsView();
  const { data, error } = useGetAttemptsQuery({
    trainingId,
    filter: view.filter,
    page: view.page,
    limit: TRAINING_PAGE_SIZE,
    ...(view.q ? { q: view.q } : {}),
  });

  return (
    // No card around it: the table is already a box of its own.
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-subtitle font-semibold text-fg">{t('title')}</h2>
        <p className="text-label text-fg-muted">{t('description')}</p>
      </div>
      <div className="flex flex-col gap-4">
        <ResultsFilters view={view} counts={data?.counts} />
        {error ? <Alert tone="error">{errorMessage(error)}</Alert> : null}
        {!error && !data && <Loading />}
        {data && <ResultsBody trainingId={trainingId} data={data} view={view} />}
      </div>
    </section>
  );
}
