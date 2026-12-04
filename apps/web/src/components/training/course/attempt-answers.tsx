'use client';

import { IconCheck, IconX } from '@tabler/icons-react';
import type { AttemptAnswerResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Loading } from '@/components/base/loading/loading';
import { Modal } from '@/components/base/modal/modal';
import { useGetAttemptQuery } from '@/lib/api/course-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { cx } from '@/lib/utils/cx';

/** The right answer is green; a wrong one that was picked is red; the rest are quiet. */
const toneOf = (right: boolean, picked: boolean): string => {
  if (right) return 'font-medium text-success';
  return picked ? 'font-medium text-danger' : 'text-fg-muted';
};

/** A tick beside the right answer, a cross beside a wrong one that was picked, and space for the rest. */
function ChoiceMark({ right, picked }: { right: boolean; picked: boolean }) {
  if (right) return <IconCheck className="mt-0.5 size-4 shrink-0" aria-hidden />;
  if (picked) return <IconX className="mt-0.5 size-4 shrink-0" aria-hidden />;
  return <span className="size-4 shrink-0" />;
}

/** One choice, with the person's pick always named. */
function Choice(props: { answer: AttemptAnswerResponse; index: number }) {
  const { answer, index } = props;
  const t = useTranslations('training.course.results.answers');
  const picked = index === answer.chosenIndex;
  const right = index === answer.correctIndex;

  return (
    <li className={cx('flex items-start gap-2 text-label', toneOf(right, picked))}>
      <ChoiceMark right={right} picked={picked} />
      <span>{answer.options[index]}</span>
      {picked && <span className="text-caption text-fg-subtle">({t('picked')})</span>}
    </li>
  );
}

function AnswerBlock({ answer, number }: { answer: AttemptAnswerResponse; number: number }) {
  return (
    <li className="rounded-control border border-line p-3">
      <p className="text-body font-medium text-fg">
        {number}. {answer.question}
      </p>
      <ul className="mt-2 flex flex-col gap-1">
        {answer.options.map((_, index) => (
          <Choice key={index} answer={answer} index={index} />
        ))}
      </ul>
    </li>
  );
}

function Answers({ trainingId, attemptId }: { trainingId: string; attemptId: string }) {
  const errorMessage = useErrorMessage();
  const { data, error } = useGetAttemptQuery({ trainingId, attemptId });
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;

  return (
    <ol className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
      {data.answers.map((answer, index) => (
        <AnswerBlock key={index} answer={answer} number={index + 1} />
      ))}
    </ol>
  );
}

/** Every question the person was asked and what they picked, from the time they sent it. */
export function AttemptAnswers({
  trainingId,
  attemptId,
}: {
  trainingId: string;
  attemptId: string;
}) {
  const t = useTranslations('training.course.results.answers');

  return (
    <Modal
      size="lg"
      title={t('title')}
      description={t('description')}
      trigger={
        <Button color="secondary" size="sm">
          {t('open')}
        </Button>
      }
    >
      {() => <Answers trainingId={trainingId} attemptId={attemptId} />}
    </Modal>
  );
}
