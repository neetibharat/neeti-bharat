import { HttpStatus } from '@nestjs/common';
import type { AttemptAnswerResponse, CourseAnswerRequest } from '@neeti-bharat/shared';
import { AppException } from '../../core/common/app.exception';

export interface GradableQuestion {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
}

export interface Grade {
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  /** What was asked and answered, as it stood, to keep on record. */
  answers: AttemptAnswerResponse[];
}

/**
 * Marks the answers. Every question has to be answered once, with one of its options; anything else is a bad request,
 * so a half-filled form cannot pass. It passes at the pass mark or above, worked out without rounding.
 */
export function grade(
  questions: readonly GradableQuestion[],
  given: readonly CourseAnswerRequest[],
  passMark: number,
): Grade {
  const byQuestion = new Map(given.map((answer) => [answer.questionId, answer.choice]));
  const complete = given.length === questions.length && byQuestion.size === questions.length;
  if (!complete) throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST);

  const answers = questions.map((question) => {
    const chosenIndex = byQuestion.get(question.id);
    if (chosenIndex === undefined || chosenIndex >= question.options.length) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST);
    }
    return {
      question: question.text,
      options: question.options,
      chosenIndex,
      correctIndex: question.correctIndex,
    };
  });
  const score = answers.filter((answer) => answer.chosenIndex === answer.correctIndex).length;
  const total = questions.length;
  return {
    score,
    total,
    percent: total === 0 ? 0 : Math.round((score * 100) / total),
    passed: total > 0 && score * 100 >= passMark * total,
    answers,
  };
}
