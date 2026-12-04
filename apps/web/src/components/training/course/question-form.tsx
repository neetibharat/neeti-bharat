'use client';

import { IconPlus, IconTrash } from '@tabler/icons-react';
import {
  QUESTION_OPTIONS_MAX,
  QUESTION_OPTIONS_MIN,
  QUESTION_OPTION_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  type QuestionRequest,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { FormActions } from '@/components/base/form-actions/form-actions';
import { Input } from '@/components/base/input/input';
import { Select } from '@/components/base/select/select';
import { Textarea } from '@/components/base/textarea/textarea';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

const LETTERS = 'ABCDEF';

export interface QuestionFormProps {
  initial: QuestionRequest;
  submitLabel: string;
  isSaving: boolean;
  error?: unknown;
  onSubmit: (values: QuestionRequest) => void;
  onCancel: () => void;
}

/** One answer in its own box, with a button to take it away once there are more than the minimum. */
function OptionRow(props: {
  index: number;
  value: string;
  canRemove: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('training.course.questions.form');
  const letter = LETTERS[props.index] ?? '';

  return (
    <div className="flex items-end gap-2">
      <Input
        label={t('answer', { letter })}
        value={props.value}
        onChange={props.onChange}
        maxLength={QUESTION_OPTION_MAX_LENGTH}
        className="flex-1"
      />
      {props.canRemove && (
        <Button
          color="tertiary"
          isIconOnly
          iconLeading={IconTrash}
          aria-label={t('removeAnswer', { letter })}
          onPress={props.onRemove}
        />
      )}
    </div>
  );
}

/** The answers, each in its own box, with a button to add one. */
function OptionFields(props: { options: string[]; onChange: (options: string[]) => void }) {
  const { options, onChange } = props;
  const t = useTranslations('training.course.questions.form');

  return (
    <div className="flex flex-col gap-3">
      {options.map((option, index) => (
        <OptionRow
          key={index}
          index={index}
          value={option}
          canRemove={options.length > QUESTION_OPTIONS_MIN}
          onChange={(value) => onChange(options.map((old, i) => (i === index ? value : old)))}
          onRemove={() => onChange(options.filter((_, i) => i !== index))}
        />
      ))}
      {options.length < QUESTION_OPTIONS_MAX && (
        <div>
          <Button
            color="tertiary"
            size="sm"
            iconLeading={IconPlus}
            onPress={() => onChange([...options, ''])}
          >
            {t('addAnswer')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The question, answers and right answer as typed so far, ready to send once none is empty. */
function useQuestionDraft(initial: QuestionRequest) {
  const [text, setText] = useState(initial.text);
  const [options, setOptions] = useState(initial.options);
  const [correct, setCorrect] = useState(initial.correctIndex);
  const trimmed = options.map((option) => option.trim());
  const right = Math.min(correct, options.length - 1);

  return {
    text,
    setText,
    options,
    setOptions,
    right,
    setCorrect,
    canSave: text.trim() !== '' && trimmed.every(Boolean),
    values: { text: text.trim(), options: trimmed, correctIndex: right },
  };
}

/** Picks the right answer from the answers as written so far. */
function RightAnswer(props: {
  options: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  const t = useTranslations('training.course.questions.form');

  return (
    <Select
      label={t('right')}
      options={props.options.map((option, index) => ({
        id: String(index),
        label: `${LETTERS[index]}. ${option.trim() || t('blank')}`,
      }))}
      selectedKey={String(props.value)}
      onSelectionChange={(id) => props.onChange(Number(id))}
    />
  );
}

/** A question, its answers, and which one is right. The right one is picked from the answers as written so far. */
export function QuestionForm(props: QuestionFormProps) {
  const t = useTranslations('training.course.questions.form');
  const errorMessage = useErrorMessage();
  const draft = useQuestionDraft(props.initial);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit(draft.values);
      }}
    >
      <Textarea
        label={t('question')}
        value={draft.text}
        onChange={draft.setText}
        maxLength={QUESTION_TEXT_MAX_LENGTH}
        rows={3}
        autoFocus
      />
      <OptionFields options={draft.options} onChange={draft.setOptions} />
      <RightAnswer options={draft.options} value={draft.right} onChange={draft.setCorrect} />
      {props.error ? <Alert tone="error">{errorMessage(props.error)}</Alert> : null}
      <FormActions
        cancelLabel={t('cancel')}
        submitLabel={props.submitLabel}
        onCancel={props.onCancel}
        isDisabled={!draft.canSave}
        isLoading={props.isSaving}
      />
    </form>
  );
}
