'use client';

import { COURSE_INTRO_MAX_LENGTH, type CourseResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { Input } from '@/components/base/input/input';
import { Textarea } from '@/components/base/textarea/textarea';
import { useSaveCourseMutation } from '@/lib/api/course-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { CourseLink } from './course-link';

interface CourseProps {
  course: CourseResponse;
  canEdit: boolean;
}

/** The link people are sent, and what they are told before they start. */
export function CourseSetup({ course, canEdit }: CourseProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <CourseLink course={course} canEdit={canEdit} />
      <CourseWords course={course} canEdit={canEdit} />
    </div>
  );
}

/** The words and the pass mark as typed so far, and whether they can be saved. */
function useWordsDraft(course: CourseResponse) {
  const [intro, setIntro] = useState(course.intro ?? '');
  const [passMark, setPassMark] = useState(String(course.passMark));
  const mark = Number(passMark);
  const valid = Number.isInteger(mark) && mark >= 1 && mark <= 100;
  const changed = intro.trim() !== (course.intro ?? '') || mark !== course.passMark;

  return { intro, setIntro, passMark, setPassMark, mark, valid, changed };
}

/** Save, for those who can edit. Nothing to save until something changed, and nothing valid to save until the mark is. */
function SaveWords({
  course,
  draft,
}: {
  course: CourseResponse;
  draft: ReturnType<typeof useWordsDraft>;
}) {
  const t = useTranslations('training.course.words');
  const errorMessage = useErrorMessage();
  const [save, { isLoading, error }] = useSaveCourseMutation();

  return (
    <>
      {error ? <Alert tone="error">{errorMessage(error)}</Alert> : null}
      <div>
        <Button
          isDisabled={!draft.valid || !draft.changed}
          isLoading={isLoading}
          onPress={() =>
            void save({
              trainingId: course.trainingId,
              intro: draft.intro.trim() || null,
              passMark: draft.mark,
            })
          }
        >
          {t('save')}
        </Button>
      </div>
    </>
  );
}

/** What people read first, and the share of the questions that must be right. */
function CourseWords({ course, canEdit }: CourseProps) {
  const t = useTranslations('training.course.words');
  const draft = useWordsDraft(course);

  return (
    <Card title={t('title')} description={t('description')}>
      <div className="flex flex-col gap-4">
        <Textarea
          label={t('intro')}
          hint={t('introHint')}
          value={draft.intro}
          onChange={draft.setIntro}
          maxLength={COURSE_INTRO_MAX_LENGTH}
          rows={6}
          isDisabled={!canEdit}
        />
        <Input
          label={t('passMark')}
          hint={t('passMarkHint')}
          type="number"
          value={draft.passMark}
          onChange={draft.setPassMark}
          isDisabled={!canEdit}
          error={draft.valid ? undefined : t('passMarkInvalid')}
          className="max-w-40"
        />
        {canEdit && <SaveWords course={course} draft={draft} />}
      </div>
    </Card>
  );
}
