import type {
  AttemptAnswerResponse,
  AttemptDetailResponse,
  AttemptRowResponse,
  CourseQuestionResponse,
  CourseResponse,
  CourseSlideResponse,
} from '@neeti-bharat/shared';
import type { Training, TrainingAttempt, TrainingQuestion } from '../../generated/prisma/client';

/** The path of the public link, which names the organisation and carries the secret. */
export const sharePathOf = (organizationId: string, token: string | null): string | null =>
  token ? `/learn/${organizationId}/${token}` : null;

/** A course can be taken once it has something to look at and something to answer. */
export const isReady = (slides: number, questions: number): boolean => slides > 0 && questions > 0;

export const toQuestion = (row: TrainingQuestion): CourseQuestionResponse => ({
  id: row.id,
  position: row.position,
  text: row.text,
  options: row.options,
  correctIndex: row.correctIndex,
});

export function toCourse(
  training: Training,
  slides: CourseSlideResponse[],
  questions: TrainingQuestion[],
): CourseResponse {
  return {
    trainingId: training.id,
    name: training.name,
    intro: training.intro,
    passMark: training.passMark,
    shareOn: training.shareOn,
    sharePath: sharePathOf(training.organizationId, training.shareToken),
    slides,
    questions: questions.map(toQuestion),
    ready: isReady(slides.length, questions.length),
  };
}

export const toAttemptRow = (
  row: TrainingAttempt,
  personName: string | null,
): AttemptRowResponse => ({
  id: row.id,
  email: row.email,
  personName,
  startedAt: row.startedAt.toISOString(),
  submittedAt: row.submittedAt?.toISOString() ?? null,
  slidesSeen: row.slidesSeen,
  slidesTotal: row.slidesTotal,
  score: row.score,
  total: row.total,
  passed: row.passed,
});

export const toAttemptDetail = (
  row: TrainingAttempt,
  personName: string | null,
): AttemptDetailResponse => ({
  ...toAttemptRow(row, personName),
  answers: (row.answers as AttemptAnswerResponse[] | null) ?? [],
});
