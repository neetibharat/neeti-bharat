import type {
  AttemptDetailResponse,
  AttemptListResponse,
  CourseProgressResponse,
  CourseResponse,
  CourseResultResponse,
  MyTrainingResponse,
  OrganizationSummary,
  PersonResponse,
  PublicCourseResponse,
  PublicQuestionsResponse,
  PublicSlidesResponse,
  TrainingResponse,
} from '@neeti-bharat/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemoryFileStorage } from '../src/core/storage/memory-file-storage';
import { startTestApp, type Client, type TestApp } from './support/test-app';

const world = {} as {
  app: TestApp;
  alice: Client;
  org: string;
  training: TrainingResponse;
  person: PersonResponse;
  files: MemoryFileStorage;
};

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(16)]);

function slides(...names: string[]): FormData {
  const form = new FormData();
  for (const name of names) form.append('files', new Blob([PNG], { type: 'image/png' }), name);
  return form;
}

const courseUrl = () => `/v1/trainings/${world.training.id}/course`;
const publicUrl = (path = '') => `/v1/public/training/${world.org}/${token}${path}`;
let token = '';

beforeAll(async () => {
  world.files = new MemoryFileStorage();
  world.app = await startTestApp({}, world.files);
  world.alice = await world.app.signIn('alice@alpha.test');
  world.org = (
    await world.alice.post<OrganizationSummary>('/v1/organizations', { name: 'Course Pvt Ltd' })
  ).body.id;
  world.person = (
    await world.alice.post<PersonResponse>(
      '/v1/people',
      { name: 'Asha Rao', email: 'asha@course.test', access: 'member' },
      world.org,
    )
  ).body;
  world.training = (
    await world.alice.post<TrainingResponse>(
      '/v1/trainings',
      { name: 'Privacy and Security Training' },
      world.org,
    )
  ).body;
});

afterAll(async () => {
  await world.app?.stop();
});

describe('setting up the course', () => {
  it('is not ready until it has a slide and a question, and says so on the public link', async () => {
    const empty = await world.alice.get<CourseResponse>(courseUrl(), world.org);
    expect(empty.body).toMatchObject({
      ready: false,
      shareOn: false,
      sharePath: null,
      passMark: 80,
    });

    // Slides come in the order a person means, not the order letters sort.
    const added = await world.alice.upload<CourseResponse>(
      `${courseUrl()}/slides`,
      slides('Slide10.png', 'Slide2.png', 'Slide1.png'),
      world.org,
    );
    expect(added.status).toBe(201);
    expect(added.body.slides.map((slide) => slide.fileName)).toEqual([
      'Slide1.png',
      'Slide2.png',
      'Slide10.png',
    ]);

    const shared = await world.alice.put<CourseResponse>(
      `${courseUrl()}/share`,
      { on: true },
      world.org,
    );
    token = shared.body.sharePath!.split('/').pop()!;
    expect(shared.body.sharePath).toBe(`/learn/${world.org}/${token}`);
    const course = await world.app.anonymous.get<PublicCourseResponse>(publicUrl());
    expect(course.body).toMatchObject({ ready: false, slideCount: 3, questionCount: 0 });
    const start = await world.app.anonymous.post(publicUrl('/start'), { email: 'a@b.test' });
    expect(start.status).toBe(409);
  });

  it('refuses a file that is not an image, and stores nothing of that upload', async () => {
    const before = world.files.objects.size;
    const form = slides('Slide4.png');
    form.append('files', new Blob(['not an image'], { type: 'image/png' }), 'Slide5.png');
    const refused = await world.alice.upload(`${courseUrl()}/slides`, form, world.org);
    expect(refused.status).toBe(415);
    expect(world.files.objects.size).toBe(before);
  });

  it('keeps a question with its right answer, and refuses one whose right answer is not among its answers', async () => {
    const question = (text: string, correctIndex: number) => ({
      text,
      options: ['one', 'two', 'three'],
      correctIndex,
    });
    const bad = await world.alice.post(`${courseUrl()}/questions`, question('Bad?', 3), world.org);
    expect(bad.status).toBe(400);
    await world.alice.post(`${courseUrl()}/questions`, question('First?', 1), world.org);
    const second = await world.alice.post<CourseResponse>(
      `${courseUrl()}/questions`,
      question('Second?', 2),
      world.org,
    );
    expect(second.body.questions.map((q) => [q.position, q.text, q.correctIndex])).toEqual([
      [1, 'First?', 1],
      [2, 'Second?', 2],
    ]);
    expect(second.body.ready).toBe(true);
  });
});

describe('the public link', () => {
  let progress: CourseProgressResponse;
  const anonymous = () => world.app.anonymous;

  it('shows what the course is about to anyone with the link, and nothing for a wrong one', async () => {
    const course = await anonymous().get<PublicCourseResponse>(publicUrl());
    expect(course.body).toMatchObject({
      organizationName: 'Course Pvt Ltd',
      name: 'Privacy and Security Training',
      slideCount: 3,
      questionCount: 2,
      passMark: 80,
      ready: true,
    });
    const wrong = await anonymous().get(`/v1/public/training/${world.org}/not-the-secret`);
    expect(wrong.status).toBe(404);
  });

  it('refuses an email that is not one', async () => {
    const reply = await anonymous().post(publicUrl('/start'), { email: 'not an email' });
    expect(reply.status).toBe(400);
  });

  it('holds the questions back until every slide has been seen', async () => {
    const started = await anonymous().post<CourseProgressResponse>(publicUrl('/start'), {
      email: 'Asha@Course.test',
    });
    progress = started.body;
    expect(progress).toMatchObject({ slidesSeen: 0, slidesTotal: 3 });
    const slideList = await anonymous().get<PublicSlidesResponse>(publicUrl('/slides'));
    expect(slideList.body.urls).toHaveLength(3);

    const early = `/attempts/${progress.attemptId}/questions`;
    expect((await anonymous().get(publicUrl(early))).status).toBe(409);
    await anonymous().put(publicUrl(`/attempts/${progress.attemptId}/progress`), { seen: 2 });
    expect((await anonymous().get(publicUrl(early))).status).toBe(409);
    // Going back never lowers it.
    const lower = await anonymous().put<CourseProgressResponse>(
      publicUrl(`/attempts/${progress.attemptId}/progress`),
      { seen: 1 },
    );
    expect(lower.body.slidesSeen).toBe(2);
    await anonymous().put(publicUrl(`/attempts/${progress.attemptId}/progress`), { seen: 3 });
  });

  it('sends the questions without their right answers', async () => {
    const reply = await anonymous().get<PublicQuestionsResponse>(
      publicUrl(`/attempts/${progress.attemptId}/questions`),
    );
    expect(reply.status).toBe(200);
    expect(reply.body.questions.map((q) => q.text)).toEqual(['First?', 'Second?']);
    expect(JSON.stringify(reply.body)).not.toContain('correctIndex');
  });

  it('marks a try that falls short, keeps it, and opens the same run again without the slides', async () => {
    const asked = await anonymous().get<PublicQuestionsResponse>(
      publicUrl(`/attempts/${progress.attemptId}/questions`),
    );
    const [first, second] = asked.body.questions;
    const answers = [
      { questionId: first!.id, choice: 1 },
      { questionId: second!.id, choice: 0 },
    ];
    const half = await anonymous().post<CourseResultResponse>(
      publicUrl(`/attempts/${progress.attemptId}/submit`),
      { answers },
    );
    expect(half.body).toMatchObject({ score: 1, total: 2, percent: 50, passed: false });
    // The same answers are not taken twice.
    const again = await anonymous().post(publicUrl(`/attempts/${progress.attemptId}/submit`), {
      answers,
    });
    expect(again.status).toBe(409);
    // A failure does not mark the training done.
    const mine = await world.alice.get<MyTrainingResponse>(
      `/v1/trainings/of/${world.person.id}`,
      world.org,
    );
    expect(mine.body.items[0]?.completedOn).toBeNull();

    const retry = await anonymous().post<CourseProgressResponse>(publicUrl('/start'), {
      email: 'asha@course.test',
    });
    expect(retry.body.slidesSeen).toBe(3);
    // An email has one run, which a try that falls short opens again.
    expect(retry.body.attemptId).toBe(progress.attemptId);
    progress = retry.body;
  });

  it('refuses a half-filled form, and passes a full one, marking the training done for the person', async () => {
    const asked = await anonymous().get<PublicQuestionsResponse>(
      publicUrl(`/attempts/${progress.attemptId}/questions`),
    );
    const [first, second] = asked.body.questions;
    const half = await anonymous().post(publicUrl(`/attempts/${progress.attemptId}/submit`), {
      answers: [{ questionId: first!.id, choice: 1 }],
    });
    expect(half.status).toBe(400);
    const passed = await anonymous().post<CourseResultResponse>(
      publicUrl(`/attempts/${progress.attemptId}/submit`),
      {
        answers: [
          { questionId: first!.id, choice: 1 },
          { questionId: second!.id, choice: 2 },
        ],
      },
    );
    expect(passed.body).toMatchObject({ score: 2, total: 2, percent: 100, passed: true });

    const mine = await world.alice.get<MyTrainingResponse>(
      `/v1/trainings/of/${world.person.id}`,
      world.org,
    );
    expect(mine.body.items[0]?.status).toBe('done');

    const restart = await anonymous().post(publicUrl('/start'), { email: 'asha@course.test' });
    expect(restart.status).toBe(409);
  });
});

describe('the results', () => {
  it('lists every run against the email, with who they are when they are on the People list', async () => {
    const list = await world.alice.get<AttemptListResponse>(`${courseUrl()}/attempts`, world.org);
    expect(list.body.counts).toEqual({ all: 1, passed: 1, failed: 0, inProgress: 0 });
    expect(list.body.attempts.map((row) => [row.email, row.passed, row.score])).toEqual([
      ['asha@course.test', true, 2],
    ]);
    expect(list.body.attempts[0]?.personName).toBe('Asha Rao');
    const failed = await world.alice.get<AttemptListResponse>(
      `${courseUrl()}/attempts?filter=failed&q=ASHA`,
      world.org,
    );
    expect(failed.body.total).toBe(0);
  });

  it('shows every answer as it was asked, even after the question is changed', async () => {
    const list = await world.alice.get<AttemptListResponse>(`${courseUrl()}/attempts`, world.org);
    const passed = list.body.attempts.find((row) => row.passed)!;
    const course = await world.alice.get<CourseResponse>(courseUrl(), world.org);
    await world.alice.put(
      `${courseUrl()}/questions/${course.body.questions[0]!.id}`,
      { text: 'Changed?', options: ['x', 'y'], correctIndex: 0 },
      world.org,
    );
    const detail = await world.alice.get<AttemptDetailResponse>(
      `${courseUrl()}/attempts/${passed.id}`,
      world.org,
    );
    expect(detail.body.answers[0]).toEqual({
      question: 'First?',
      options: ['one', 'two', 'three'],
      chosenIndex: 1,
      correctIndex: 1,
    });
  });

  it('is for admins and auditors, and not for anyone without a login', async () => {
    expect((await world.app.anonymous.get(`${courseUrl()}/attempts`)).status).toBe(401);
  });
});

describe('switching the link off and replacing it', () => {
  it('stops the link working, and brings the same address back when it is turned on again', async () => {
    await world.alice.put(`${courseUrl()}/share`, { on: false }, world.org);
    expect((await world.app.anonymous.get(publicUrl())).status).toBe(404);
    await world.alice.put(`${courseUrl()}/share`, { on: true }, world.org);
    expect((await world.app.anonymous.get(publicUrl())).status).toBe(200);
  });

  it('makes the old link stop working when it is replaced', async () => {
    const replaced = await world.alice.post<CourseResponse>(
      `${courseUrl()}/share/replace`,
      undefined,
      world.org,
    );
    expect((await world.app.anonymous.get(publicUrl())).status).toBe(404);
    const next = replaced.body.sharePath!.split('/').pop()!;
    expect(next).not.toBe(token);
    token = next;
    expect((await world.app.anonymous.get(publicUrl())).status).toBe(200);
  });

  it('stops the link working once the training is archived', async () => {
    await world.alice.post(`/v1/trainings/${world.training.id}/archive`, undefined, world.org);
    expect((await world.app.anonymous.get(publicUrl())).status).toBe(404);
  });
});
