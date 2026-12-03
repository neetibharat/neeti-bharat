'use client';

import type {
  CourseProgressResponse,
  CourseResultResponse,
  PublicQuestionResponse,
} from '@neeti-bharat/shared';
import { useRef, useState } from 'react';
import {
  useGetPublicQuestionsMutation,
  useGetPublicSlidesMutation,
  useSaveSlideProgressMutation,
  useStartCourseMutation,
  useSubmitCourseMutation,
  type PublicRef,
} from '@/lib/api/course-api';
import { saveEmail } from '@/lib/learn';

export type Step = 'welcome' | 'slides' | 'quiz' | 'result';

/** What a step of work hands back: what went wrong, or nothing. */
type Failure = unknown;

/** Runs a step of work with the busy sign on, and keeps what went wrong to show. */
function useRunner() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Failure>(null);

  async function run(work: () => Promise<Failure>): Promise<void> {
    setBusy(true);
    setProblem(null);
    setProblem((await work()) ?? null);
    setBusy(false);
  }

  return { busy, problem, run };
}

/** The run for one email: where they are in the slides, the slide images, and noting each slide seen. */
function useAttempt(ref: PublicRef) {
  const [progress, setProgress] = useState<CourseProgressResponse | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const [start] = useStartCourseMutation();
  const [loadSlides] = useGetPublicSlidesMutation();
  const [saveProgress] = useSaveSlideProgressMutation();

  async function open(email: string): Promise<CourseProgressResponse | { error: Failure }> {
    const started = await start({ ...ref, email });
    if ('error' in started) return { error: started.error };
    const slides = await loadSlides(ref);
    if ('error' in slides) return { error: slides.error };
    setProgress(started.data);
    setUrls(slides.data.urls);
    return started.data;
  }

  /** Notes how far the person has got. It only ever goes up, and is sent without making them wait. */
  function see(seen: number) {
    if (!progress || seen <= progress.slidesSeen) return;
    setProgress({ ...progress, slidesSeen: seen });
    pending.current = saveProgress({ ...ref, attemptId: progress.attemptId, seen });
  }

  return { progress, urls, open, see, settle: () => pending.current };
}

/** The questions, and sending the answers. */
function useQuiz(ref: PublicRef) {
  const [questions, setQuestions] = useState<PublicQuestionResponse[]>([]);
  const [result, setResult] = useState<CourseResultResponse | null>(null);
  const [loadQuestions] = useGetPublicQuestionsMutation();
  const [submitAnswers] = useSubmitCourseMutation();

  async function load(attemptId: string): Promise<Failure> {
    const loaded = await loadQuestions({ ...ref, attemptId });
    if ('error' in loaded) return loaded.error;
    setQuestions(loaded.data.questions);
    return null;
  }

  async function send(attemptId: string, answers: Record<string, number>): Promise<Failure> {
    const list = Object.entries(answers).map(([questionId, choice]) => ({ questionId, choice }));
    const sent = await submitAnswers({ ...ref, attemptId, answers: list });
    if ('error' in sent) return sent.error;
    setResult(sent.data);
    return null;
  }

  return { questions, result, load, send, forget: () => setResult(null) };
}

/**
 * Starts, or picks up where they left off: the slides if any are unseen, the questions if not. The email is kept so
 * that a second try needs no typing.
 */
function useOpener(
  attempt: ReturnType<typeof useAttempt>,
  quiz: ReturnType<typeof useQuiz>,
  setStep: (step: Step) => void,
) {
  const email = useRef('');

  async function open(address: string): Promise<Failure> {
    email.current = address.trim();
    const opened = await attempt.open(email.current);
    if ('error' in opened) return opened.error;
    saveEmail(email.current);
    quiz.forget();
    if (opened.slidesSeen < opened.slidesTotal) return setStep('slides');
    const failed = await quiz.load(opened.attemptId);
    if (!failed) setStep('quiz');
    return failed;
  }

  return { open, again: () => open(email.current) };
}

/**
 * Where the person is in the course and what they can do next. The slides come first, and the questions are only asked
 * for once every slide has been seen.
 */
export function useCourseFlow(ref: PublicRef) {
  const [step, setStep] = useState<Step>('welcome');
  const { busy, problem, run } = useRunner();
  const attempt = useAttempt(ref);
  const quiz = useQuiz(ref);
  const { open, again } = useOpener(attempt, quiz, setStep);

  const finishSlides = () =>
    run(async () => {
      // After a try that was sent, the questions are another try.
      if (quiz.result) return again();
      await attempt.settle();
      const failed = await quiz.load(attempt.progress!.attemptId);
      if (!failed) setStep('quiz');
      return failed;
    });

  const submit = (answers: Record<string, number>) =>
    run(async () => {
      const failed = await quiz.send(attempt.progress!.attemptId, answers);
      if (!failed) setStep('result');
      return failed;
    });

  return {
    step,
    busy,
    problem,
    attempt,
    quiz,
    finishSlides,
    submit,
    begin: (address: string) => run(() => open(address)),
    again: () => run(again),
    reviewSlides: () => setStep('slides'),
  };
}
