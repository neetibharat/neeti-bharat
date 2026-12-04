'use client';

import type { PublicQuestionResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { RadioGroup } from '@/components/base/radio-group/radio-group';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { allAnswered } from '@/lib/learn';

/** What has been picked so far, how many are answered, and whether every question is. */
function useAnswers(questions: PublicQuestionResponse[]) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const ids = questions.map((question) => question.id);

  return {
    answers,
    pick: (id: string, choice: number) => setAnswers((now) => ({ ...now, [id]: choice })),
    answered: ids.filter((id) => answers[id] !== undefined).length,
    ready: allAnswered(ids, answers),
  };
}

/** One question with its answers, one to pick. */
function Question(props: {
  question: PublicQuestionResponse;
  number: number;
  value: number | undefined;
  onPick: (choice: number) => void;
}) {
  const { question, number, value } = props;

  return (
    <RadioGroup
      label={`${number}. ${question.text}`}
      options={question.options.map((label, index) => ({ id: String(index), label }))}
      value={value === undefined ? null : String(value)}
      onChange={(id) => props.onPick(Number(id))}
    />
  );
}

/** How many are answered, the way back to the slides, and Send. */
function QuizFooter(props: {
  answered: number;
  total: number;
  ready: boolean;
  busy: boolean;
  onSend: () => void;
  onReview: () => void;
}) {
  const t = useTranslations('learn.quiz');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button color="tertiary" onPress={props.onReview}>
        {t('review')}
      </Button>
      <div className="flex items-center gap-4">
        <span className="text-label text-fg-muted tabular-nums">
          {t('answered', { done: props.answered, total: props.total })}
        </span>
        <Button size="lg" isDisabled={!props.ready} isLoading={props.busy} onPress={props.onSend}>
          {t('send')}
        </Button>
      </div>
    </div>
  );
}

/** The questions, all on one page. Sending is only possible once every one has an answer. */
export function LearnQuiz(props: {
  questions: PublicQuestionResponse[];
  busy: boolean;
  problem: unknown;
  onSubmit: (answers: Record<string, number>) => void;
  onReview: () => void;
}) {
  const { questions } = props;
  const t = useTranslations('learn.quiz');
  const errorMessage = useErrorMessage();
  const mine = useAnswers(questions);

  return (
    <Card title={t('title')} description={t('description')}>
      <div className="flex flex-col gap-6">
        {questions.map((question, index) => (
          <Question
            key={question.id}
            question={question}
            number={index + 1}
            value={mine.answers[question.id]}
            onPick={(choice) => mine.pick(question.id, choice)}
          />
        ))}
        {props.problem ? <Alert tone="error">{errorMessage(props.problem)}</Alert> : null}
        <QuizFooter
          answered={mine.answered}
          total={questions.length}
          ready={mine.ready}
          busy={props.busy}
          onSend={() => props.onSubmit(mine.answers)}
          onReview={props.onReview}
        />
      </div>
    </Card>
  );
}
