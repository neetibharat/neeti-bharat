'use client';

import { IconCircleCheck } from '@tabler/icons-react';
import type { CourseResultResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/base/card/card';

/** A tick, green for a pass and quiet for anything less. */
function ResultMark({ passed }: { passed: boolean }) {
  return (
    <span
      className={
        passed
          ? 'grid size-14 place-items-center rounded-full bg-success-soft text-success'
          : 'grid size-14 place-items-center rounded-full bg-surface-muted text-fg-muted'
      }
    >
      <IconCircleCheck className="size-8" aria-hidden />
    </span>
  );
}

/** How they did. The course is taken once, so this is the end whether it was a pass or not. */
export function LearnResult({ result }: { result: CourseResultResponse }) {
  const t = useTranslations('learn.result');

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
      </div>
    </Card>
  );
}
