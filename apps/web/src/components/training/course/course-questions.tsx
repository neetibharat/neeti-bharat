'use client';

import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconHelpCircle,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import type { CourseQuestionResponse, CourseResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Modal } from '@/components/base/modal/modal';
import { Tooltip } from '@/components/base/tooltip/tooltip';
import {
  useAddCourseQuestionMutation,
  useOrderCourseQuestionsMutation,
  useRemoveCourseQuestionMutation,
  useUpdateCourseQuestionMutation,
} from '@/lib/api/course-api';
import { cx } from '@/lib/utils/cx';
import { QuestionForm } from './question-form';

const BLANK = { text: '', options: ['', '', ''], correctIndex: 0 };

interface CardProps {
  trainingId: string;
  question: CourseQuestionResponse;
  all: CourseQuestionResponse[];
}

/** An icon button that names what it does on hover and to screen readers. */
function IconAction(props: {
  label: string;
  icon: typeof IconTrash;
  isDisabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Tooltip label={props.label}>
      <Button
        color="tertiary"
        size="sm"
        isIconOnly
        iconLeading={props.icon}
        aria-label={props.label}
        isDisabled={props.isDisabled}
        onPress={props.onPress}
      />
    </Tooltip>
  );
}

function AddQuestion({ trainingId }: { trainingId: string }) {
  const t = useTranslations('training.course.questions');
  const [add, { isLoading, error }] = useAddCourseQuestionMutation();

  return (
    <Modal
      size="lg"
      title={t('addTitle')}
      trigger={
        <Button color="secondary" iconLeading={IconPlus}>
          {t('add')}
        </Button>
      }
    >
      {(close) => (
        <QuestionForm
          initial={BLANK}
          submitLabel={t('addSubmit')}
          isSaving={isLoading}
          error={error}
          onCancel={close}
          onSubmit={async (values) => {
            const result = await add({ trainingId, ...values });
            if (!('error' in result)) close();
          }}
        />
      )}
    </Modal>
  );
}

function EditQuestion({ trainingId, question }: Omit<CardProps, 'all'>) {
  const t = useTranslations('training.course.questions');
  const [update, { isLoading, error }] = useUpdateCourseQuestionMutation();

  return (
    <Modal
      size="lg"
      title={t('editTitle')}
      trigger={<IconAction label={t('edit')} icon={IconPencil} />}
    >
      {(close) => (
        <QuestionForm
          initial={question}
          submitLabel={t('editSubmit')}
          isSaving={isLoading}
          error={error}
          onCancel={close}
          onSubmit={async (values) => {
            const result = await update({ trainingId, questionId: question.id, ...values });
            if (!('error' in result)) close();
          }}
        />
      )}
    </Modal>
  );
}

/** The answers of one question, the right one marked with a tick and a colour. */
function Answers({ question }: { question: CourseQuestionResponse }) {
  const t = useTranslations('training.course.questions');

  return (
    <ul className="mt-2 flex flex-col gap-1">
      {question.options.map((option, index) => {
        const right = index === question.correctIndex;
        return (
          <li
            key={index}
            className={cx(
              'flex items-start gap-2 text-label',
              right ? 'font-medium text-success' : 'text-fg-muted',
            )}
          >
            {right ? (
              <IconCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <span className="size-4 shrink-0" aria-hidden />
            )}
            <span>{option}</span>
            {right && <span className="sr-only">{t('rightAnswer')}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Move a question up or down, change it, or take it out. Taking it out asks first. */
function QuestionActions({ trainingId, question, all }: CardProps) {
  const t = useTranslations('training.course.questions');
  const [order, { isLoading }] = useOrderCourseQuestionsMutation();
  const [remove] = useRemoveCourseQuestionMutation();
  const index = all.findIndex((candidate) => candidate.id === question.id);

  function move(by: -1 | 1) {
    const ids = all.map((candidate) => candidate.id);
    [ids[index], ids[index + by]] = [ids[index + by]!, ids[index]!];
    void order({ trainingId, ids });
  }

  return (
    <div className="flex shrink-0 items-center">
      <IconAction
        label={t('moveUp')}
        icon={IconArrowUp}
        isDisabled={index === 0 || isLoading}
        onPress={() => move(-1)}
      />
      <IconAction
        label={t('moveDown')}
        icon={IconArrowDown}
        isDisabled={index === all.length - 1 || isLoading}
        onPress={() => move(1)}
      />
      <EditQuestion trainingId={trainingId} question={question} />
      <ConfirmDialog
        trigger={<IconAction label={t('remove')} icon={IconTrash} />}
        title={t('removeTitle', { number: question.position })}
        description={t('removeBody')}
        confirmLabel={t('removeConfirm')}
        onConfirm={() => remove({ trainingId, questionId: question.id })}
      />
    </div>
  );
}

function QuestionCard(props: CardProps & { canEdit: boolean }) {
  const { question } = props;

  return (
    <li className="flex items-start gap-3 rounded-control border border-line bg-surface p-4">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-muted text-label font-semibold text-fg tabular-nums">
        {question.position}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-fg">{question.text}</p>
        <Answers question={question} />
      </div>
      {props.canEdit && <QuestionActions {...props} />}
    </li>
  );
}

/** The questions people answer after the slides, each with its answers and the right one marked. */
export function CourseQuestions({ course, canEdit }: { course: CourseResponse; canEdit: boolean }) {
  const t = useTranslations('training.course.questions');
  const add = canEdit ? <AddQuestion trainingId={course.trainingId} /> : undefined;
  const empty = course.questions.length === 0;

  return (
    <Card title={t('title')} description={t('description')} actions={empty ? undefined : add}>
      {empty ? (
        <EmptyState
          icon={IconHelpCircle}
          title={t('emptyTitle')}
          description={t('emptyBody')}
          action={add}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {course.questions.map((question) => (
            <QuestionCard
              key={question.id}
              trainingId={course.trainingId}
              question={question}
              all={course.questions}
              canEdit={canEdit}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
