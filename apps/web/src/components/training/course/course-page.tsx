'use client';

import type { CourseResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Breadcrumb } from '@/components/base/breadcrumb/breadcrumb';
import { Loading } from '@/components/base/loading/loading';
import { PageHeader } from '@/components/base/page-header/page-header';
import { Tabs, type TabItem } from '@/components/base/tabs/tabs';
import { useCan } from '@/components/providers/user-provider';
import { useGetCourseQuery } from '@/lib/api/course-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { CourseQuestions } from './course-questions';
import { CourseResults } from './course-results';
import { CourseSetup } from './course-setup';
import { CourseSlides } from './course-slides';

/** The four tabs, each labelled with how much is in it. */
function useCourseTabs(course: CourseResponse, canEdit: boolean): TabItem[] {
  const t = useTranslations('training.course.tabs');

  return [
    {
      id: 'setup',
      label: t('setup'),
      content: <CourseSetup course={course} canEdit={canEdit} />,
    },
    {
      id: 'slides',
      label: t('slides', { count: course.slides.length }),
      content: <CourseSlides course={course} canEdit={canEdit} />,
    },
    {
      id: 'questions',
      label: t('questions', { count: course.questions.length }),
      content: <CourseQuestions course={course} canEdit={canEdit} />,
    },
    {
      id: 'results',
      label: t('results'),
      content: <CourseResults trainingId={course.trainingId} />,
    },
  ];
}

function CourseBody({ course }: { course: CourseResponse }) {
  const t = useTranslations('training.course');
  const tTraining = useTranslations('training');
  const { canEdit } = useCan();
  const tabs = useCourseTabs(course, canEdit);

  return (
    <>
      <Breadcrumb
        crumbs={[{ label: tTraining('title'), href: '/training' }, { label: course.name }]}
      />
      <PageHeader title={course.name} description={t('description')} />
      <Tabs defaultSelectedKey="setup" tabs={tabs} />
    </>
  );
}

/**
 * A training's course: what people are told, the slides they look through, the questions they answer, the public link
 * that takes them there, and what each of them answered.
 */
export function CoursePage({ trainingId }: { trainingId: string }) {
  const errorMessage = useErrorMessage();
  const { data, error } = useGetCourseQuery(trainingId);

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;

  return <CourseBody course={data} />;
}
