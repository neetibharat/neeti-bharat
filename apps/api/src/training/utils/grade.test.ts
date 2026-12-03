import { describe, expect, it } from 'vitest';
import { grade, type GradableQuestion } from './grade';

const questions: GradableQuestion[] = [
  { id: 'q1', text: 'One?', options: ['a', 'b', 'c'], correctIndex: 2 },
  { id: 'q2', text: 'Two?', options: ['a', 'b'], correctIndex: 0 },
  { id: 'q3', text: 'Three?', options: ['a', 'b', 'c'], correctIndex: 1 },
  { id: 'q4', text: 'Four?', options: ['a', 'b', 'c'], correctIndex: 1 },
  { id: 'q5', text: 'Five?', options: ['a', 'b', 'c'], correctIndex: 0 },
];

const answer = (choices: number[]) =>
  questions.map((question, index) => ({ questionId: question.id, choice: choices[index]! }));

describe('grade', () => {
  it('counts the right answers and keeps what was asked and picked', () => {
    const result = grade(questions, answer([2, 0, 1, 1, 0]), 80);
    expect(result).toMatchObject({ score: 5, total: 5, percent: 100, passed: true });
    expect(result.answers[0]).toEqual({
      question: 'One?',
      options: ['a', 'b', 'c'],
      chosenIndex: 2,
      correctIndex: 2,
    });
  });

  it('passes exactly at the pass mark and fails just under it', () => {
    expect(grade(questions, answer([2, 0, 1, 1, 2]), 80)).toMatchObject({ score: 4, passed: true });
    expect(grade(questions, answer([2, 0, 1, 0, 2]), 80)).toMatchObject({
      score: 3,
      passed: false,
    });
  });

  it('does not round a near miss up to a pass', () => {
    const three = questions.slice(0, 3);
    const picks = [
      { questionId: 'q1', choice: 2 },
      { questionId: 'q2', choice: 0 },
      { questionId: 'q3', choice: 0 },
    ];
    // Two of three is 66.7%, which rounds to 67 and must not pass a mark of 67.
    expect(grade(three, picks, 67)).toMatchObject({ percent: 67, passed: false });
  });

  it.each([
    ['a question left out', answer([2, 0, 1, 1, 0]).slice(1)],
    [
      'a question answered twice',
      [...answer([2, 0, 1, 1, 0]).slice(1), { questionId: 'q2', choice: 0 }],
    ],
    [
      'an unknown question',
      [...answer([2, 0, 1, 1, 0]).slice(1), { questionId: 'nope', choice: 0 }],
    ],
    ['an option that does not exist', answer([2, 0, 1, 1, 9])],
  ])('refuses %s', (_name, given) => {
    expect(() => grade(questions, given, 80)).toThrowError();
  });

  it('never passes a course with no questions', () => {
    expect(grade([], [], 80)).toMatchObject({ total: 0, percent: 0, passed: false });
  });
});
