import { describe, expect, it, vi } from 'vitest';
import type { ActivityService } from '../../activity/services/activity.service';
import { withOrgStore } from '../../core/org/org-context';
import type { FileStorage } from '../../core/storage/file-storage';
import type { PersonDirectory } from '../../people/services/person-directory';
import type { CourseRepository } from '../repositories/course.repository';
import type { TrainingRepository } from '../repositories/training.repository';
import { PublicCourseService } from './public-course.service';

const now = new Date('2026-12-03T10:00:00.000Z');

const training = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  organizationId: 'o1',
  name: 'Privacy and Security Training',
  about: null,
  intro: 'Why this matters',
  passMark: 80,
  shareOn: true,
  shareToken: 'secret',
  archivedAt: null,
  ...over,
});

const attempt = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  trainingId: 't1',
  email: 'asha@example.com',
  personId: null,
  slidesSeen: 0,
  slidesTotal: 3,
  submittedAt: null,
  ...over,
});

const questions = [
  { id: 'q1', text: 'One?', options: ['a', 'b'], correctIndex: 1 },
  { id: 'q2', text: 'Two?', options: ['a', 'b'], correctIndex: 0 },
];

function build(
  found: ReturnType<typeof training> | null = training(),
  latest: ReturnType<typeof attempt> | null = null,
) {
  const courses = {
    openOrganizationName: vi.fn().mockResolvedValue('Techdome'),
    findShared: vi.fn().mockResolvedValue(found),
    countSlides: vi.fn().mockResolvedValue(3),
    questions: vi.fn().mockResolvedValue(questions),
    slides: vi.fn().mockResolvedValue([]),
    attemptOf: vi.fn().mockResolvedValue(latest),
    reopenAttempt: vi.fn().mockImplementation(async (row) => ({ ...row, submittedAt: null })),
    lastPass: vi.fn().mockResolvedValue(null),
    startAttempt: vi.fn().mockImplementation(async (data) => attempt(data)),
    findAttempt: vi.fn().mockResolvedValue(latest),
    raiseSlidesSeen: vi
      .fn()
      .mockImplementation(async (row, seen) => ({ ...row, slidesSeen: seen })),
    submitAttempt: vi.fn().mockResolvedValue({}),
  } as unknown as CourseRepository;
  const trainings = { complete: vi.fn().mockResolvedValue({}) } as unknown as TrainingRepository;
  const directory = {
    findByEmail: vi.fn().mockResolvedValue({ id: 'p1', name: 'Asha' }),
  } as unknown as PersonDirectory;
  const activity = { record: vi.fn().mockResolvedValue(undefined) } as unknown as ActivityService;
  const storage = { signedDownloadUrl: vi.fn() } as unknown as FileStorage;
  const service = new PublicCourseService(courses, trainings, directory, storage, activity);
  return { service, courses, trainings, activity };
}

const run = <T>(work: () => Promise<T>) => withOrgStore(work);

describe('PublicCourseService links', () => {
  it('says not found for a wrong secret, a link that is off, an archived training and a closed organisation', async () => {
    for (const setup of [
      build(null),
      build(training({ archivedAt: now })),
      (() => {
        const built = build();
        vi.mocked(built.courses.openOrganizationName).mockResolvedValue(null);
        return built;
      })(),
    ]) {
      await expect(run(() => setup.service.course('o1', 'secret'))).rejects.toMatchObject({
        status: 404,
      });
    }
  });

  it('shows what the course is about and whether it is ready', async () => {
    const { service } = build();
    await expect(run(() => service.course('o1', 'secret'))).resolves.toMatchObject({
      organizationName: 'Techdome',
      slideCount: 3,
      questionCount: 2,
      passMark: 80,
      ready: true,
    });
  });
});

describe('PublicCourseService.start', () => {
  it('starts a run for the email, tied to the person when they are on the list', async () => {
    const { service, courses } = build();
    const progress = await run(() => service.start('o1', 'secret', { email: 'asha@example.com' }));
    expect(courses.startAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'asha@example.com', personId: 'p1', slidesTotal: 3 }),
    );
    expect(progress).toMatchObject({ slidesSeen: 0, slidesTotal: 3 });
  });

  it('picks up the run they left unfinished instead of starting another', async () => {
    const { service, courses } = build(training(), attempt({ slidesSeen: 2 }));
    const progress = await run(() => service.start('o1', 'secret', { email: 'asha@example.com' }));
    expect(courses.startAttempt).not.toHaveBeenCalled();
    expect(progress.slidesSeen).toBe(2);
  });

  it('opens the same run again for someone who fell short, keeping the slides they saw', async () => {
    const fell = attempt({ slidesSeen: 3, submittedAt: now, passed: false });
    const { service, courses } = build(training(), fell);
    await run(() => service.start('o1', 'secret', { email: 'asha@example.com' }));
    expect(courses.reopenAttempt).toHaveBeenCalledWith(fell, 3);
    expect(courses.startAttempt).not.toHaveBeenCalled();
  });

  it('refuses someone who has already passed', async () => {
    const { service, courses } = build(
      training(),
      attempt({ slidesSeen: 3, submittedAt: now, passed: true }),
    );
    await expect(
      run(() => service.start('o1', 'secret', { email: 'asha@example.com' })),
    ).rejects.toMatchObject({ status: 409 });
    expect(courses.reopenAttempt).not.toHaveBeenCalled();
  });

  it('refuses a course with no questions', async () => {
    const { service, courses } = build();
    vi.mocked(courses.questions).mockResolvedValue([]);
    await expect(
      run(() => service.start('o1', 'secret', { email: 'asha@example.com' })),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('PublicCourseService questions and submit', () => {
  it('holds the questions back until every slide has been seen', async () => {
    const { service } = build(training(), attempt({ slidesSeen: 2 }));
    await expect(run(() => service.questions('o1', 'secret', 'a1'))).rejects.toMatchObject({
      status: 409,
    });
    const done = build(training(), attempt({ slidesSeen: 3 }));
    const sent = await run(() => done.service.questions('o1', 'secret', 'a1'));
    expect(sent.questions).toEqual([
      { id: 'q1', text: 'One?', options: ['a', 'b'] },
      { id: 'q2', text: 'Two?', options: ['a', 'b'] },
    ]);
  });

  it('keeps a pass, marks the training done for the person and logs it', async () => {
    const { service, courses, trainings, activity } = build(training(), attempt({ slidesSeen: 3 }));
    const result = await run(() =>
      service.submit(
        'o1',
        'secret',
        'a1',
        {
          answers: [
            { questionId: 'q1', choice: 1 },
            { questionId: 'q2', choice: 0 },
          ],
        },
        now,
      ),
    );
    expect(result).toMatchObject({ score: 2, total: 2, passed: true });
    expect(courses.submitAttempt).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ passed: true, personId: 'p1', at: now }),
    );
    expect(trainings.complete).toHaveBeenCalledWith('t1', 'p1', now);
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'TRAINING_COURSE_PASSED',
        actor: { label: 'asha@example.com' },
      }),
    );
  });

  it('keeps a failure but does not mark the training done', async () => {
    const { service, trainings, activity } = build(training(), attempt({ slidesSeen: 3 }));
    const result = await run(() =>
      service.submit(
        'o1',
        'secret',
        'a1',
        {
          answers: [
            { questionId: 'q1', choice: 0 },
            { questionId: 'q2', choice: 1 },
          ],
        },
        now,
      ),
    );
    expect(result).toMatchObject({ score: 0, passed: false });
    expect(trainings.complete).not.toHaveBeenCalled();
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TRAINING_COURSE_FAILED' }),
    );
  });

  it('keeps the answer of someone who is not on the People list, and marks nothing done', async () => {
    const { service, trainings } = build(training(), attempt({ slidesSeen: 3 }));
    const unknown = { findByEmail: vi.fn().mockResolvedValue(null) };
    (service as unknown as { directory: unknown }).directory = unknown;
    await run(() =>
      service.submit(
        'o1',
        'secret',
        'a1',
        {
          answers: [
            { questionId: 'q1', choice: 1 },
            { questionId: 'q2', choice: 0 },
          ],
        },
        now,
      ),
    );
    expect(trainings.complete).not.toHaveBeenCalled();
  });

  it('refuses answers sent twice', async () => {
    const { service } = build(training(), attempt({ slidesSeen: 3, submittedAt: now }));
    await expect(
      run(() => service.submit('o1', 'secret', 'a1', { answers: [] }, now)),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe('PublicCourseService.progress', () => {
  it('raises the count of slides seen', async () => {
    const { service, courses } = build(training(), attempt());
    const progress = await run(() => service.progress('o1', 'secret', 'a1', { seen: 2 }));
    expect(courses.raiseSlidesSeen).toHaveBeenCalled();
    expect(progress.slidesSeen).toBe(2);
  });
});
