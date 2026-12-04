'use client';

import { IconArrowLeft, IconArrowRight, IconPhotoPlus, IconTrash } from '@tabler/icons-react';
import {
  SLIDE_EXTENSIONS,
  SLIDE_MAX_BYTES,
  type CourseResponse,
  type CourseSlideResponse,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { DropZone } from '@/components/base/drop-zone/drop-zone';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Tooltip } from '@/components/base/tooltip/tooltip';
import {
  useAddCourseSlidesMutation,
  useOrderCourseSlidesMutation,
  useRemoveCourseSlideMutation,
} from '@/lib/api/course-api';
import { formatFileSize } from '@/lib/file-size';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

interface TileProps {
  trainingId: string;
  slide: CourseSlideResponse;
  all: CourseSlideResponse[];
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

/** Move a slide earlier or later, or take it out. Taking it out asks first. */
function SlideActions({ trainingId, slide, all }: TileProps) {
  const t = useTranslations('training.course.slides');
  const [order, { isLoading }] = useOrderCourseSlidesMutation();
  const [remove] = useRemoveCourseSlideMutation();
  const index = all.findIndex((candidate) => candidate.id === slide.id);

  function move(by: -1 | 1) {
    const ids = all.map((candidate) => candidate.id);
    [ids[index], ids[index + by]] = [ids[index + by]!, ids[index]!];
    void order({ trainingId, ids });
  }

  return (
    <div className="flex items-center">
      <IconAction
        label={t('moveEarlier')}
        icon={IconArrowLeft}
        isDisabled={index === 0 || isLoading}
        onPress={() => move(-1)}
      />
      <IconAction
        label={t('moveLater')}
        icon={IconArrowRight}
        isDisabled={index === all.length - 1 || isLoading}
        onPress={() => move(1)}
      />
      <ConfirmDialog
        trigger={<IconAction label={t('remove')} icon={IconTrash} />}
        title={t('removeTitle', { number: slide.position })}
        description={t('removeBody')}
        confirmLabel={t('removeConfirm')}
        onConfirm={() => remove({ trainingId, slideId: slide.id })}
      />
    </div>
  );
}

/** One slide as a picture with its number, and, for those who can edit, buttons to move or remove it. */
function SlideTile(props: TileProps & { canEdit: boolean }) {
  const { slide } = props;
  const t = useTranslations('training.course.slides');

  return (
    <li className="flex flex-col gap-2 rounded-control border border-line bg-surface p-2">
      {/* The address expires, so the image cannot go through the image optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={slide.url}
        alt={t('alt', { number: slide.position })}
        className="aspect-video w-full rounded-control bg-surface-muted object-contain"
      />
      <div className="flex items-center justify-between gap-1">
        <span className="text-label font-semibold text-fg tabular-nums">{slide.position}</span>
        {props.canEdit && <SlideActions {...props} />}
      </div>
    </li>
  );
}

/** Where images are dropped. Each is checked in the browser first, and again by the API. */
function AddSlides({ trainingId }: { trainingId: string }) {
  const t = useTranslations('training.course.slides');
  const errorMessage = useErrorMessage();
  const [add, { isLoading, error }] = useAddCourseSlidesMutation();

  return (
    <div className="flex flex-col gap-3">
      <DropZone
        label={t('dropTitle')}
        hint={t('dropHint', {
          types: SLIDE_EXTENSIONS.map((type) => type.toUpperCase()).join(', '),
          max: formatFileSize(SLIDE_MAX_BYTES),
        })}
        buttonLabel={t('choose')}
        loadingLabel={t('uploading')}
        isLoading={isLoading}
        accept={SLIDE_EXTENSIONS.map((type) => `.${type}`)}
        onFiles={(files) => void add({ trainingId, files })}
      />
      {error ? <Alert tone="error">{errorMessage(error)}</Alert> : null}
    </div>
  );
}

/** The slides in the order people see them, and a place to add more. */
export function CourseSlides({ course, canEdit }: { course: CourseResponse; canEdit: boolean }) {
  const t = useTranslations('training.course.slides');

  return (
    <Card title={t('title')} description={t('description')}>
      <div className="flex flex-col gap-4">
        {course.slides.length === 0 ? (
          <EmptyState icon={IconPhotoPlus} title={t('emptyTitle')} description={t('emptyBody')} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {course.slides.map((slide) => (
              <SlideTile
                key={slide.id}
                trainingId={course.trainingId}
                slide={slide}
                all={course.slides}
                canEdit={canEdit}
              />
            ))}
          </ul>
        )}
        {canEdit && <AddSlides trainingId={course.trainingId} />}
      </div>
    </Card>
  );
}
