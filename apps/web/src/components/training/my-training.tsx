'use client';

import { IconSchool } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Loading } from '@/components/base/loading/loading';
import { useCan } from '@/components/providers/user-provider';
import { useGetMyTrainingQuery } from '@/lib/api/training-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { NoTrainings } from './manage-trainings';
import { TrainingList } from './training-list';

/** The signed-in person's own trainings, each to take and mark done. */
export function MyTraining() {
  const t = useTranslations('training.mine');
  const errorMessage = useErrorMessage();
  const { canEdit, isAdmin } = useCan();
  const { data, error } = useGetMyTrainingQuery();

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;
  if (data.items.length === 0 && isAdmin) return <NoTrainings />;
  if (data.items.length === 0) {
    return <EmptyState icon={IconSchool} title={t('none.title')} description={t('none.body')} />;
  }
  return (
    <div className="flex flex-col gap-4">
      <TrainingList items={data.items} canAct={canEdit} />
    </div>
  );
}
