'use client';

import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { cx } from '@/lib/utils/cx';

/** Loads the next slide in the background, so turning the page does not wait. */
function usePreload(urls: string[], index: number) {
  useEffect(() => {
    const next = urls[index + 1];
    if (next) new Image().src = next;
  }, [urls, index]);
}

/** Left and right arrow keys turn the page, as in any slide show. */
function useArrowKeys(go: (by: -1 | 1) => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}

/** Little round marks under the slide, one for each, so the person can see where they are and jump back. */
function Dots(props: {
  total: number;
  index: number;
  seen: number;
  onPick: (index: number) => void;
}) {
  const t = useTranslations('learn.slides');

  return (
    <ol className="flex flex-wrap justify-center gap-1.5">
      {Array.from({ length: props.total }, (_, i) => (
        <li key={i}>
          <button
            type="button"
            aria-label={t('goTo', { number: i + 1 })}
            aria-current={i === props.index ? 'step' : undefined}
            disabled={i >= props.seen}
            onClick={() => props.onPick(i)}
            className={cx(
              'size-2.5 rounded-full transition-colors focus-visible:focus-ring',
              i === props.index ? 'bg-brand' : i < props.seen ? 'bg-brand/40' : 'bg-line-strong',
              i < props.seen && i !== props.index && 'cursor-pointer hover:bg-brand/70',
            )}
          />
        </li>
      ))}
    </ol>
  );
}

/** The slide on the screen. */
function SlideImage(props: { url: string | undefined; number: number; total: number }) {
  const t = useTranslations('learn.slides');

  return (
    <>
      {/* The address expires, so the image cannot go through the image optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={props.url}
        alt={t('alt', { number: props.number, total: props.total })}
        // As wide as the page allows, but never so tall that the buttons fall below the fold.
        className="mx-auto aspect-video w-[min(100%,calc((100vh_-_15rem)*16/9))] rounded-card border border-line/70 bg-surface object-contain shadow-card"
      />
    </>
  );
}

/** Previous and Next, and on the last slide the way on to the questions. */
function SlideButtons(props: {
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onGo: (by: -1 | 1) => void;
  onFinish: () => void;
}) {
  const t = useTranslations('learn.slides');

  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        color="secondary"
        iconLeading={IconChevronLeft}
        isDisabled={props.isFirst}
        onPress={() => props.onGo(-1)}
      >
        {t('previous')}
      </Button>
      {props.isLast ? (
        <Button size="lg" isLoading={props.busy} onPress={props.onFinish}>
          {t('toQuestions')}
        </Button>
      ) : (
        <Button onPress={() => props.onGo(1)}>
          {t('next')}
          <IconChevronRight className="size-4" aria-hidden />
        </Button>
      )}
    </div>
  );
}

/**
 * The slides, one at a time, turned with the buttons or the arrow keys. Moving on counts the slide as seen, and the
 * way to the questions opens on the last one. Slides not yet reached cannot be jumped to.
 */
export function LearnSlides(props: {
  urls: string[];
  seen: number;
  startAt: number;
  busy: boolean;
  problem: unknown;
  onSee: (seen: number) => void;
  /** Which slide is on the screen now, counting from 1, for the bar along the top. */
  onShow: (number: number) => void;
  onFinish: () => void;
}) {
  const { urls, seen, onSee } = props;
  const errorMessage = useErrorMessage();
  const [index, setIndex] = useState(Math.min(props.startAt, urls.length - 1));
  const last = index === urls.length - 1;
  const go = (by: -1 | 1) => setIndex((now) => Math.max(0, Math.min(urls.length - 1, now + by)));

  usePreload(urls, index);
  useArrowKeys(go);
  // A slide counts as seen once it is on the screen, and the bar along the top follows the one shown.
  useEffect(() => {
    onSee(index + 1);
    props.onShow(index + 1);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-4">
      <SlideImage url={urls[index]} number={index + 1} total={urls.length} />
      <Dots total={urls.length} index={index} seen={Math.max(seen, index + 1)} onPick={setIndex} />
      {props.problem ? <Alert tone="error">{errorMessage(props.problem)}</Alert> : null}
      <SlideButtons
        isFirst={index === 0}
        isLast={last}
        busy={props.busy}
        onGo={go}
        onFinish={props.onFinish}
      />
    </div>
  );
}
