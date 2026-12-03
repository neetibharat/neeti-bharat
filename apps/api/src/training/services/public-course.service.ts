import { HttpStatus, Injectable } from '@nestjs/common';
import {
  SLIDE_LINK_SECONDS,
  type CourseProgressResponse,
  type CourseResultResponse,
  type PublicCourseResponse,
  type PublicQuestionsResponse,
  type PublicSlidesResponse,
} from '@neeti-bharat/shared';
import { ActivityService } from '../../activity/services/activity.service';
import { AppException } from '../../core/common/app.exception';
import { enterOrganization } from '../../core/org/org-context';
import { FileStorage } from '../../core/storage/file-storage';
import type { Training, TrainingAttempt } from '../../generated/prisma/client';
import { PersonDirectory } from '../../people/services/person-directory';
import type { SlideProgressInput, StartCourseInput, SubmitCourseInput } from '../dto/course.dto';
import { CourseRepository } from '../repositories/course.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { isReady } from '../utils/course-view';
import { grade } from '../utils/grade';

/** The course as the person at the other end of the public link takes it. No one is signed in; the link is the key. */
@Injectable()
export class PublicCourseService {
  constructor(
    private readonly courses: CourseRepository,
    private readonly trainings: TrainingRepository,
    private readonly directory: PersonDirectory,
    private readonly storage: FileStorage,
    private readonly activity: ActivityService,
  ) {}

  /** What the page shows first. */
  async course(organizationId: string, token: string): Promise<PublicCourseResponse> {
    const { training, organizationName } = await this.open(organizationId, token);
    const [slideCount, questions] = await Promise.all([
      this.courses.countSlides(training.id),
      this.courses.questions(training.id),
    ]);
    return {
      organizationName,
      name: training.name,
      about: training.about,
      intro: training.intro,
      slideCount,
      questionCount: questions.length,
      passMark: training.passMark,
      ready: isReady(slideCount, questions.length),
    };
  }

  /**
   * Starts a run for this email, or picks up the one they left unfinished. Someone starting again after a run that
   * was finished does not have to look at the slides a second time.
   */
  async start(
    organizationId: string,
    token: string,
    input: StartCourseInput,
  ): Promise<CourseProgressResponse> {
    const { training } = await this.open(organizationId, token);
    const slidesTotal = await this.courses.countSlides(training.id);
    await this.requireReady(training, slidesTotal);
    const [latest, passed, person] = await Promise.all([
      this.courses.latestAttempt(training.id, input.email),
      this.courses.lastPass(training.id, input.email),
      this.directory.findByEmail(input.email),
    ]);
    const attempt =
      unfinished(latest, slidesTotal) ??
      (await this.courses.startAttempt({
        trainingId: training.id,
        email: input.email,
        personId: person?.id ?? null,
        slidesTotal,
        slidesSeen: carriedSlides(latest, slidesTotal),
      }));
    return progressOf(attempt, passed?.submittedAt ?? null);
  }

  /** Short-lived addresses of the slide images, in order. */
  async slides(organizationId: string, token: string): Promise<PublicSlidesResponse> {
    const { training } = await this.open(organizationId, token);
    const slides = await this.courses.slides(training.id);
    const urls = await Promise.all(
      slides.map((slide) =>
        this.storage.signedDownloadUrl(slide.fileKey, {
          fileName: slide.fileName,
          contentType: slide.fileType,
          expiresInSeconds: SLIDE_LINK_SECONDS,
        }),
      ),
    );
    return { urls };
  }

  async progress(
    organizationId: string,
    token: string,
    attemptId: string,
    input: SlideProgressInput,
  ): Promise<CourseProgressResponse> {
    const { training } = await this.open(organizationId, token);
    const attempt = await this.openAttempt(training.id, attemptId);
    return progressOf(await this.courses.raiseSlidesSeen(attempt, input.seen), null);
  }

  /** The questions, once every slide has been seen. The right answers are not sent. */
  async questions(
    organizationId: string,
    token: string,
    attemptId: string,
  ): Promise<PublicQuestionsResponse> {
    const { training } = await this.open(organizationId, token);
    const attempt = await this.openAttempt(training.id, attemptId);
    requireSlidesSeen(attempt);
    const questions = await this.courses.questions(training.id);
    return {
      questions: questions.map(({ id, text, options }) => ({ id, text, options })),
    };
  }

  /** Marks the answers and keeps them. Passing marks the training done for the person, if they are on the People list. */
  async submit(
    organizationId: string,
    token: string,
    attemptId: string,
    input: SubmitCourseInput,
    now: Date,
  ): Promise<CourseResultResponse> {
    const { training } = await this.open(organizationId, token);
    const attempt = await this.openAttempt(training.id, attemptId);
    requireSlidesSeen(attempt);
    const questions = await this.courses.questions(training.id);
    const result = grade(questions, input.answers, training.passMark);
    const person = await this.directory.findByEmail(attempt.email);
    await this.courses.submitAttempt(attempt.id, {
      ...result,
      personId: person?.id ?? null,
      at: now,
    });
    if (result.passed && person) await this.trainings.complete(training.id, person.id, now);
    await this.activity.record({
      actor: { label: attempt.email },
      action: result.passed ? 'TRAINING_COURSE_PASSED' : 'TRAINING_COURSE_FAILED',
      subject: { type: 'training', id: training.id },
      details: {
        name: training.name,
        email: attempt.email,
        score: result.score,
        total: result.total,
      },
    });
    return {
      score: result.score,
      total: result.total,
      percent: result.percent,
      passMark: training.passMark,
      passed: result.passed,
    };
  }

  /**
   * The training behind a link, if the link is on and the training is in use. Anything else, from a wrong secret to
   * a closed organisation, is the same "not found", so a link cannot be used to find out what exists.
   */
  private async open(
    organizationId: string,
    token: string,
  ): Promise<{ training: Training; organizationName: string }> {
    enterOrganization(organizationId);
    const organizationName = await this.courses.openOrganizationName(organizationId);
    const training = organizationName ? await this.courses.findShared(token) : null;
    if (!organizationName || !training || training.archivedAt) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return { training, organizationName };
  }

  private async openAttempt(trainingId: string, attemptId: string): Promise<TrainingAttempt> {
    const attempt = await this.courses.findAttempt(trainingId, attemptId);
    if (!attempt) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    if (attempt.submittedAt)
      throw new AppException('COURSE_ALREADY_SUBMITTED', HttpStatus.CONFLICT);
    return attempt;
  }

  private async requireReady(training: Training, slides: number): Promise<void> {
    const questions = (await this.courses.questions(training.id)).length;
    if (!isReady(slides, questions)) {
      throw new AppException('COURSE_NOT_READY', HttpStatus.CONFLICT);
    }
  }
}

/** The run to carry on with: one that was not sent, over the same number of slides. */
const unfinished = (latest: TrainingAttempt | null, slidesTotal: number): TrainingAttempt | null =>
  latest && !latest.submittedAt && latest.slidesTotal === slidesTotal ? latest : null;

/** A new run keeps the slides already seen, unless the slides were changed since. */
const carriedSlides = (latest: TrainingAttempt | null, slidesTotal: number): number =>
  latest?.slidesTotal === slidesTotal ? latest.slidesSeen : 0;

const requireSlidesSeen = (attempt: TrainingAttempt): void => {
  if (attempt.slidesSeen < attempt.slidesTotal) {
    throw new AppException('COURSE_SLIDES_UNFINISHED', HttpStatus.CONFLICT);
  }
};

const progressOf = (attempt: TrainingAttempt, passedAt: Date | null): CourseProgressResponse => ({
  attemptId: attempt.id,
  slidesSeen: attempt.slidesSeen,
  slidesTotal: attempt.slidesTotal,
  passedOn: passedAt ? passedAt.toISOString() : null,
});
