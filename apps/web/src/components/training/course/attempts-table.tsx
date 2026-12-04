'use client';

import type { AttemptRowResponse } from '@neeti-bharat/shared';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/base/badge/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from '@/components/base/table/table';
import { AttemptAnswers } from './attempt-answers';

/** Passed, not passed, or still on the way: the result as a coloured word. */
function ResultBadge({ row }: { row: AttemptRowResponse }) {
  const t = useTranslations('training.course.results');
  if (row.passed === null) return <Badge color="gray">{t('status.inProgress')}</Badge>;
  return row.passed ? (
    <Badge color="success">{t('status.passed')}</Badge>
  ) : (
    <Badge color="warning">{t('status.failed')}</Badge>
  );
}

function Row({ trainingId, row }: { trainingId: string; row: AttemptRowResponse }) {
  const t = useTranslations('training.course.results');
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <TableRow>
      <TableCell>
        <span className="block font-medium text-fg">{row.personName ?? row.email}</span>
        {row.personName && <span className="block text-label text-fg-muted">{row.email}</span>}
      </TableCell>
      <TableCell className="text-fg-muted">{when(row.submittedAt ?? row.startedAt)}</TableCell>
      <TableCell className="text-fg-muted tabular-nums">
        {t('slidesOf', { seen: row.slidesSeen, total: row.slidesTotal })}
      </TableCell>
      <TableCell className="text-fg tabular-nums">
        {row.score === null ? '–' : t('scoreOf', { score: row.score, total: row.total ?? 0 })}
      </TableCell>
      <TableCell>
        <ResultBadge row={row} />
      </TableCell>
      <TableCell>
        <div className="flex justify-end">
          {row.submittedAt && <AttemptAnswers trainingId={trainingId} attemptId={row.id} />}
        </div>
      </TableCell>
    </TableRow>
  );
}

/** One page of runs through the course. */
export function AttemptsTable(props: { trainingId: string; attempts: AttemptRowResponse[] }) {
  const t = useTranslations('training.course.results.columns');

  return (
    <Table aria-label={t('person')}>
      <TableHeader>
        <TableColumn isRowHeader>{t('person')}</TableColumn>
        <TableColumn>{t('when')}</TableColumn>
        <TableColumn>{t('slides')}</TableColumn>
        <TableColumn>{t('score')}</TableColumn>
        <TableColumn>{t('result')}</TableColumn>
        <TableColumn>
          <span className="sr-only">{t('actions')}</span>
        </TableColumn>
      </TableHeader>
      <TableBody>
        {props.attempts.map((row) => (
          <Row key={row.id} trainingId={props.trainingId} row={row} />
        ))}
      </TableBody>
    </Table>
  );
}
