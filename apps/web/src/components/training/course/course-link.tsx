'use client';

import { IconCheck, IconCopy, IconExternalLink } from '@tabler/icons-react';
import type { CourseResponse } from '@neeti-bharat/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { Input } from '@/components/base/input/input';
import { Switch } from '@/components/base/switch/switch';
import { useReplaceCourseLinkMutation, useSetCourseShareMutation } from '@/lib/api/course-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

/** The full address people open: this site, the language, and the path that carries the secret. */
function useShareUrl(sharePath: string | null): string | null {
  const locale = useLocale();
  if (!sharePath || typeof window === 'undefined') return null;
  return `${window.location.origin}/${locale}${sharePath}`;
}

/** Copies the address, and says so for a moment. A browser that refuses leaves the address selected to copy by hand. */
function CopyButton({ url }: { url: string }) {
  const t = useTranslations('training.course.link');
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button
      color="secondary"
      iconLeading={copied ? IconCheck : IconCopy}
      onPress={() => void copy()}
    >
      {t(copied ? 'copied' : 'copy')}
    </Button>
  );
}

function ReplaceLink({ trainingId }: { trainingId: string }) {
  const t = useTranslations('training.course.link');
  const [replace] = useReplaceCourseLinkMutation();

  return (
    <ConfirmDialog
      trigger={<Button color="tertiary">{t('replace')}</Button>}
      title={t('replaceTitle')}
      description={t('replaceBody')}
      confirmLabel={t('replaceConfirm')}
      onConfirm={() => replace(trainingId)}
    />
  );
}

/** The address, with Copy and Open, and a way to cancel it by making a new one. */
function LinkAddress({ course, url }: { course: CourseResponse; url: string }) {
  const t = useTranslations('training.course.link');

  return (
    <div className="flex flex-col gap-3">
      <Input aria-label={t('address')} value={url} isReadOnly onFocus={(e) => e.target.select()} />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton url={url} />
        <Button
          color="secondary"
          iconLeading={IconExternalLink}
          onPress={() => window.open(url, '_blank', 'noopener,noreferrer')}
        >
          {t('open')}
        </Button>
        <ReplaceLink trainingId={course.trainingId} />
      </div>
    </div>
  );
}

/** The address while the link is on, and a reminder of what switching it off did while it is off. */
function LinkState({ course, url }: { course: CourseResponse; url: string | null }) {
  const t = useTranslations('training.course.link');
  if (course.shareOn) return url ? <LinkAddress course={course} url={url} /> : null;
  return course.sharePath ? <p className="text-label text-fg-muted">{t('stopped')}</p> : null;
}

/** Turns the public link on or off, and shows the address while there is one. */
export function CourseLink({ course, canEdit }: { course: CourseResponse; canEdit: boolean }) {
  const t = useTranslations('training.course.link');
  const errorMessage = useErrorMessage();
  const [setShare, { isLoading, error }] = useSetCourseShareMutation();
  const url = useShareUrl(course.sharePath);

  return (
    <Card title={t('title')} description={t('description')}>
      <div className="flex flex-col gap-4">
        <Switch
          isSelected={course.shareOn}
          isDisabled={!canEdit || isLoading}
          onChange={(on) => void setShare({ trainingId: course.trainingId, on })}
        >
          {t(course.shareOn ? 'on' : 'off')}
        </Switch>
        {!course.ready && <Alert>{t('notReady')}</Alert>}
        {error ? <Alert tone="error">{errorMessage(error)}</Alert> : null}
        <LinkState course={course} url={url} />
      </div>
    </Card>
  );
}
