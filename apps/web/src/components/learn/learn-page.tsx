'use client';

import { IconLinkOff } from '@tabler/icons-react';
import type { PublicCourseResponse } from '@neeti-bharat/shared';
import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Loading } from '@/components/base/loading/loading';
import { ProgressBar } from '@/components/base/progress-bar/progress-bar';
import { useGetPublicCourseQuery, type PublicRef } from '@/lib/api/course-api';
import { slidePercent } from '@/lib/learn';
import { cx } from '@/lib/utils/cx';
import { LearnQuiz } from './learn-quiz';
import { LearnResult } from './learn-result';
import { LearnSlides } from './learn-slides';
import { LearnWelcome } from './learn-welcome';
import { useCourseFlow } from './use-course-flow';

interface StepProps {
  flow: ReturnType<typeof useCourseFlow>;
  course: PublicCourseResponse;
  onShow: (number: number) => void;
}

/** How far through the slides the person is, counted against the course until their own run says otherwise. */
function slidesOf({ flow, course }: Pick<StepProps, 'flow' | 'course'>) {
  const { progress } = flow.attempt;
  return { seen: progress?.slidesSeen ?? 0, total: progress?.slidesTotal ?? course.slideCount };
}

/** The page around every step: a plain background, and the person's progress through the slides along the top. */
function Frame(props: { top?: ReactNode; wide?: boolean; children: ReactNode }) {
  const { top, wide, children } = props;
  // The slides use the width there is; everything else reads best in a narrow column.
  const width = wide ? 'max-w-6xl' : 'max-w-3xl';

  return (
    <div className="min-h-screen bg-page">
      {top && (
        <div className="sticky top-0 z-10 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
          <div className={cx('mx-auto', width)}>{top}</div>
        </div>
      )}
      <main className={cx('mx-auto flex flex-col gap-4 px-4 py-8', width)}>{children}</main>
    </div>
  );
}

/** The progress along the top: slide by slide, and full once every slide has been seen. */
function TopBar({ seen, total }: { seen: number; total: number }) {
  const t = useTranslations('learn.progress');

  return (
    <ProgressBar
      label={t('label')}
      valueText={seen >= total ? t('done') : t('slide', { seen, total })}
      value={slidePercent(seen, total)}
      tone={seen >= total ? 'success' : 'brand'}
    />
  );
}

/** A link that does not work, is switched off, or was replaced. Nothing more is said about why. */
function NotWorking() {
  const t = useTranslations('learn.notWorking');

  return (
    <Frame>
      <EmptyState icon={IconLinkOff} title={t('title')} description={t('body')} />
    </Frame>
  );
}

function WelcomeStep({ flow, course }: StepProps) {
  return (
    <LearnWelcome
      course={course}
      busy={flow.busy}
      problem={flow.problem}
      onStart={(email) => void flow.begin(email)}
    />
  );
}

function SlidesStep(props: StepProps) {
  const { flow } = props;
  const { seen, total } = slidesOf(props);

  return (
    <LearnSlides
      urls={flow.attempt.urls}
      seen={seen}
      startAt={seen >= total ? 0 : Math.max(0, seen - 1)}
      busy={flow.busy}
      problem={flow.problem}
      onSee={flow.attempt.see}
      onShow={props.onShow}
      onFinish={() => void flow.finishSlides()}
    />
  );
}

function QuizStep({ flow }: StepProps) {
  return (
    <LearnQuiz
      questions={flow.quiz.questions}
      busy={flow.busy}
      problem={flow.problem}
      onSubmit={(answers) => void flow.submit(answers)}
      onReview={flow.reviewSlides}
    />
  );
}

function ResultStep({ flow }: StepProps) {
  if (!flow.quiz.result) return null;

  return (
    <LearnResult
      result={flow.quiz.result}
      busy={flow.busy}
      problem={flow.problem}
      onAgain={() => void flow.again()}
      onReview={flow.reviewSlides}
    />
  );
}

/** The step the person is on. */
function Step(props: StepProps) {
  switch (props.flow.step) {
    case 'welcome':
      return <WelcomeStep {...props} />;
    case 'slides':
      return <SlidesStep {...props} />;
    case 'quiz':
      return <QuizStep {...props} />;
    case 'result':
      return <ResultStep {...props} />;
  }
}

/**
 * What the public link opens: the context and an email, then the slides with progress along the top, then the
 * questions, then the result. No one signs in; the email is how the answers are kept.
 */
export function LearnPage(props: PublicRef) {
  const { data, error } = useGetPublicCourseQuery(props);
  const flow = useCourseFlow(props);
  const [shown, setShown] = useState(0);

  if (error) return <NotWorking />;
  if (!data) {
    return (
      <Frame>
        <Loading />
      </Frame>
    );
  }
  const { seen, total } = slidesOf({ flow, course: data });
  // While looking through the slides the bar shows the slide on the screen, so it goes back when they do.
  const at = flow.step === 'slides' && shown > 0 ? shown : seen;

  return (
    <Frame
      wide={flow.step === 'slides'}
      top={flow.step === 'welcome' ? undefined : <TopBar seen={at} total={total} />}
    >
      <Step flow={flow} course={data} onShow={setShown} />
    </Frame>
  );
}
