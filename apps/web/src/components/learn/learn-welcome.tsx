'use client';

import type { PublicCourseResponse } from '@neeti-bharat/shared';
import { COURSE_EMAIL_MAX_LENGTH } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { Input } from '@/components/base/input/input';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { looksLikeEmail, readSavedEmail } from '@/lib/learn';

/** What to expect: how many slides and questions there are, and what it takes to pass. */
function Facts({ course }: { course: PublicCourseResponse }) {
  const t = useTranslations('learn.welcome');

  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1 text-label text-fg-muted">
      <li>{t('slides', { count: course.slideCount })}</li>
      <li>{t('questions', { count: course.questionCount })}</li>
      <li>{t('passMark', { percent: course.passMark })}</li>
    </ul>
  );
}

/** The email is asked for here and nowhere else. It is how the answers are kept against a person. */
function StartForm(props: { busy: boolean; problem: unknown; onStart: (email: string) => void }) {
  const t = useTranslations('learn.welcome');
  const errorMessage = useErrorMessage();
  // This form only shows once the course has loaded in the browser, so reading storage here cannot differ from the server.
  const [email, setEmail] = useState(readSavedEmail);
  const [touched, setTouched] = useState(false);
  const invalid = touched && !looksLikeEmail(email);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (looksLikeEmail(email)) props.onStart(email);
      }}
    >
      <Input
        label={t('email')}
        hint={t('emailHint')}
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        onBlur={() => setTouched(true)}
        maxLength={COURSE_EMAIL_MAX_LENGTH}
        isRequired
        error={invalid ? t('emailInvalid') : undefined}
      />
      {props.problem ? <Alert tone="error">{errorMessage(props.problem)}</Alert> : null}
      <div>
        <Button type="submit" size="lg" isLoading={props.busy}>
          {t('start')}
        </Button>
      </div>
    </form>
  );
}

/**
 * The first screen: what the training is, why people are being asked to take it, how long it is, and the email that
 * starts it. A course that is not ready says so instead of asking for an email.
 */
export function LearnWelcome(props: {
  course: PublicCourseResponse;
  busy: boolean;
  problem: unknown;
  onStart: (email: string) => void;
}) {
  const { course } = props;
  const t = useTranslations('learn.welcome');

  return (
    <Card>
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-label font-semibold text-brand">{course.organizationName}</p>
          <h1 className="mt-1 text-hero font-medium tracking-tight text-fg">{course.name}</h1>
          {course.about && <p className="mt-2 text-body text-fg-muted">{course.about}</p>}
        </div>
        {course.intro && (
          <div className="rounded-control bg-surface-muted p-4">
            <p className="text-label font-semibold text-fg">{t('aboutTitle')}</p>
            <p className="mt-1 text-body whitespace-pre-wrap text-fg">{course.intro}</p>
          </div>
        )}
        <Facts course={course} />
        {course.ready ? (
          <StartForm busy={props.busy} problem={props.problem} onStart={props.onStart} />
        ) : (
          <Alert>{t('notReady')}</Alert>
        )}
      </div>
    </Card>
  );
}
