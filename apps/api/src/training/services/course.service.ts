import { randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  SLIDES_MAX,
  SLIDE_LINK_SECONDS,
  type AttemptDetailResponse,
  type AttemptListResponse,
  type CourseResponse,
  type CourseSlideResponse,
} from '@neeti-bharat/shared';
import { ActivityService, type ActivityActor } from '../../activity/services/activity.service';
import { AppException } from '../../core/common/app.exception';
import { currentOrganizationId } from '../../core/org/org-context';
import { FileStorage } from '../../core/storage/file-storage';
import type { UploadedFile } from '../../frameworks/utils/evidence-file';
import type { TrainingSlide } from '../../generated/prisma/client';
import type {
  CourseOrderInput,
  CourseShareInput,
  ListAttemptsQuery,
  QuestionInput,
  SaveCourseInput,
} from '../dto/course.dto';
import { CourseRepository } from '../repositories/course.repository';
import { toAttemptDetail, toAttemptRow, toCourse } from '../utils/course-view';
import { byNaturalName, checkSlideFile, slideFileKey } from '../utils/slide-file';

type LinkChange = 'on' | 'off' | 'replaced';

/** What an admin sets up for a training's course: the words, the slides, the questions and the link. */
@Injectable()
export class CourseService {
  private readonly logger = new Logger(CourseService.name);

  constructor(
    private readonly courses: CourseRepository,
    private readonly storage: FileStorage,
    private readonly activity: ActivityService,
  ) {}

  async get(trainingId: string): Promise<CourseResponse> {
    const training = await this.find(trainingId);
    const [slides, questions] = await Promise.all([
      this.courses.slides(trainingId),
      this.courses.questions(trainingId),
    ]);
    return toCourse(training, await this.withLinks(slides), questions);
  }

  async save(
    trainingId: string,
    input: SaveCourseInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    await this.courses.saveSettings(trainingId, input);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  /** Turns the public link on or off. The secret is made the first time it is turned on and kept after that. */
  async setShare(
    trainingId: string,
    input: CourseShareInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    const training = await this.requireInUse(trainingId);
    const token = training.shareToken ?? newToken();
    await this.courses.setShare(trainingId, { shareOn: input.on, shareToken: token });
    await this.recordLink(trainingId, input.on ? 'on' : 'off', actor);
    return this.get(trainingId);
  }

  /** A new secret, so the old link stops working and anyone holding it needs the new one. */
  async replaceLink(trainingId: string, actor: ActivityActor): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    await this.courses.setShare(trainingId, { shareToken: newToken() });
    await this.recordLink(trainingId, 'replaced', actor);
    return this.get(trainingId);
  }

  /** Adds images after the last slide. Every file is checked before any is stored, so a bad one adds nothing. */
  async addSlides(
    trainingId: string,
    files: UploadedFile[],
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    if (!this.storage.isEnabled()) {
      throw new AppException('STORAGE_NOT_CONFIGURED', HttpStatus.SERVICE_UNAVAILABLE);
    }
    if (files.length === 0) throw new AppException('FILE_REQUIRED', HttpStatus.BAD_REQUEST);
    const have = await this.courses.countSlides(trainingId);
    if (have + files.length > SLIDES_MAX) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST);
    }
    const checked = files.map((file) => ({ file, ...checkSlideFile(file) })).sort(byNaturalName);
    const stored = await this.store(trainingId, checked);
    try {
      await this.courses.addSlides(trainingId, stored);
    } catch (error) {
      await Promise.all(stored.map((slide) => this.discard(slide.fileKey)));
      throw error;
    }
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async removeSlide(
    trainingId: string,
    slideId: string,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    const slide = await this.courses.findSlide(trainingId, slideId);
    if (!slide) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    await this.courses.removeSlide(trainingId, slideId);
    await this.discard(slide.fileKey);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async orderSlides(
    trainingId: string,
    input: CourseOrderInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    const current = await this.courses.slides(trainingId);
    assertSameIds(
      input.ids,
      current.map((slide) => slide.id),
    );
    await this.courses.orderSlides(trainingId, input.ids);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async addQuestion(
    trainingId: string,
    input: QuestionInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    await this.courses.addQuestion(trainingId, input);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async updateQuestion(
    trainingId: string,
    questionId: string,
    input: QuestionInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    await this.requireQuestion(trainingId, questionId);
    await this.courses.updateQuestion(questionId, input);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async removeQuestion(
    trainingId: string,
    questionId: string,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    await this.requireQuestion(trainingId, questionId);
    await this.courses.removeQuestion(trainingId, questionId);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  async orderQuestions(
    trainingId: string,
    input: CourseOrderInput,
    actor: ActivityActor,
  ): Promise<CourseResponse> {
    await this.requireInUse(trainingId);
    const current = await this.courses.questions(trainingId);
    assertSameIds(
      input.ids,
      current.map((question) => question.id),
    );
    await this.courses.orderQuestions(trainingId, input.ids);
    await this.recordEdit(trainingId, actor);
    return this.get(trainingId);
  }

  /** One page of the runs through the course, newest first. */
  async attempts(trainingId: string, query: ListAttemptsQuery): Promise<AttemptListResponse> {
    await this.find(trainingId);
    const [{ rows, total }, counts] = await Promise.all([
      this.courses.attemptsPage(trainingId, query),
      this.courses.attemptCounts(trainingId, query.q),
    ]);
    const names = await this.namesFor(rows.map((row) => row.personId));
    return {
      attempts: rows.map((row) => toAttemptRow(row, names.get(row.personId ?? '') ?? null)),
      total,
      page: query.page,
      pageSize: query.limit,
      counts,
    };
  }

  /** One run with every answer. */
  async attempt(trainingId: string, attemptId: string): Promise<AttemptDetailResponse> {
    await this.find(trainingId);
    const row = await this.courses.findAttempt(trainingId, attemptId);
    if (!row) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const names = await this.namesFor([row.personId]);
    return toAttemptDetail(row, names.get(row.personId ?? '') ?? null);
  }

  private async namesFor(ids: (string | null)[]): Promise<Map<string, string>> {
    return this.courses.personNames([...new Set(ids.filter((id): id is string => id !== null))]);
  }

  private async withLinks(slides: TrainingSlide[]): Promise<CourseSlideResponse[]> {
    return Promise.all(
      slides.map(async (slide) => ({
        id: slide.id,
        position: slide.position,
        fileName: slide.fileName,
        url: await this.storage.signedDownloadUrl(slide.fileKey, {
          fileName: slide.fileName,
          contentType: slide.fileType,
          expiresInSeconds: SLIDE_LINK_SECONDS,
        }),
      })),
    );
  }

  private async store(
    trainingId: string,
    checked: { file: UploadedFile; fileName: string; contentType: string }[],
  ) {
    const organizationId = currentOrganizationId();
    const stored: { id: string; fileKey: string; fileName: string; fileType: string }[] = [];
    try {
      for (const { file, fileName, contentType } of checked) {
        const id = randomUUID();
        const fileKey = slideFileKey(organizationId, trainingId, id, fileName);
        await this.storage.put(fileKey, file.buffer, { contentType });
        stored.push({ id, fileKey, fileName, fileType: contentType });
      }
    } catch (error) {
      await Promise.all(stored.map((slide) => this.discard(slide.fileKey)));
      throw error;
    }
    return stored;
  }

  private async discard(key: string): Promise<void> {
    try {
      await this.storage.remove(key);
    } catch (error) {
      this.logger.error(`Could not remove stored slide ${key}`, error);
    }
  }

  private async find(trainingId: string) {
    const training = await this.courses.findTraining(trainingId);
    if (!training) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    return training;
  }

  private async requireInUse(trainingId: string) {
    const training = await this.find(trainingId);
    if (training.archivedAt) throw new AppException('CONFLICT', HttpStatus.CONFLICT);
    return training;
  }

  private async requireQuestion(trainingId: string, questionId: string): Promise<void> {
    if (!(await this.courses.findQuestion(trainingId, questionId))) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
  }

  private async recordEdit(trainingId: string, actor: ActivityActor): Promise<void> {
    const training = await this.find(trainingId);
    await this.activity.record({
      actor,
      action: 'TRAINING_COURSE_EDITED',
      subject: { type: 'training', id: trainingId },
      details: { name: training.name },
    });
  }

  private async recordLink(
    trainingId: string,
    change: LinkChange,
    actor: ActivityActor,
  ): Promise<void> {
    const training = await this.find(trainingId);
    await this.activity.record({
      actor,
      action: 'TRAINING_LINK_CHANGED',
      subject: { type: 'training', id: trainingId },
      details: { name: training.name, change },
    });
  }
}

/** Long enough that it cannot be guessed. */
const newToken = (): string => randomBytes(24).toString('base64url');

/** A new order must name every item once, and nothing else. */
function assertSameIds(given: string[], current: string[]): void {
  const same =
    given.length === current.length &&
    new Set(given).size === given.length &&
    given.every((id) => current.includes(id));
  if (!same) throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST);
}
