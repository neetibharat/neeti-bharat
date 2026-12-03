import { setRequestLocale } from 'next-intl/server';
import { CoursePage } from '@/components/training/course/course-page';
import { requireLocale } from '@/i18n/require-locale';

interface CourseRouteProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function CourseRoute({ params }: CourseRouteProps) {
  const { locale, id } = await params;
  setRequestLocale(requireLocale(locale));

  return <CoursePage trainingId={id} />;
}
