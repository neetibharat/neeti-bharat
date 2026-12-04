'use client';

import { IconCircleCheck, IconInfoCircle, IconRefresh } from '@tabler/icons-react';
import type { CourseResultResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

/** A green tick for a pass, and a quiet note mark for anything less: a tick on "Not quite" reads as a mistake. */
function ResultMark({ passed }: { passed: boolean }) {
  const Mark = passed ? IconCircleCheck : IconInfoCircle;

  return (
    <span
      className={
        passed
          ? 'grid size-14 place-items-center rounded-full bg-success-soft text-success'
          : 'grid size-14 place-items-center rounded-full bg-surface-muted text-fg-muted'
      }
    >
      <Mark className="size-8" aria-hidden />
    </span>
  );
}

/** The two ways on after a try that fell short. */
function TryAgain(props: { busy: boolean; onAgain: () => void; onReview: () => void }) {
  const t = useTranslations('learn.result');

  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button iconLeading={IconRefresh} isLoading={props.busy} onPress={props.onAgain}>
        {t('again')}
      </Button>
      <Button color="secondary" onPress={props.onReview}>
        {t('review')}
      </Button>
    </div>
  );
}

/** How they did. A pass is the end. Anything less shows the score and the pass mark, and lets them try again. */
export function LearnResult(props: {
  result: CourseResultResponse;
  busy: boolean;
  problem: unknown;
  onAgain: () => void;
  onReview: () => void;
}) {
  const { result } = props;
  const t = useTranslations('learn.result');
  const errorMessage = useErrorMessage();

  return (
    <Card>
      <div className="flex flex-col items-center gap-4 px-2 py-6 text-center">
        <ResultMark passed={result.passed} />
        <h1 className="text-hero font-medium tracking-tight text-fg">
          {t(result.passed ? 'passedTitle' : 'failedTitle')}
        </h1>
        <p className="text-subtitle font-semibold text-fg tabular-nums">
          {t('score', { score: result.score, total: result.total, percent: result.percent })}
        </p>
        <p className="max-w-md text-body text-fg-muted">
          {t(result.passed ? 'passedBody' : 'failedBody', { passMark: result.passMark })}
        </p>
        {props.problem ? <Alert tone="error">{errorMessage(props.problem)}</Alert> : null}
        {!result.passed && (
          <TryAgain busy={props.busy} onAgain={props.onAgain} onReview={props.onReview} />
        )}
      </div>
    </Card>
  );
}
