import { Injectable } from '@nestjs/common';
import type { AttemptAnswerResponse, AttemptCounts, AttemptFilter } from '@neeti-bharat/shared';
import { currentOrganizationId } from '../../core/org/org-context';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  Prisma,
  type Training,
  type TrainingAttempt,
  type TrainingQuestion,
  type TrainingSlide,
} from '../../generated/prisma/client';

export interface NewSlide {
  id: string;
  fileKey: string;
  fileName: string;
  fileType: string;
}

export interface QuestionValues {
  text: string;
  options: string[];
  correctIndex: number;
}

export interface AttemptSubmission {
  score: number;
  total: number;
  passed: boolean;
  answers: AttemptAnswerResponse[];
  personId: string | null;
  at: Date;
}

export interface AttemptsPage {
  q?: string;
  filter: AttemptFilter;
  page: number;
  limit: number;
}

const WHERE_FILTER: Record<AttemptFilter, Prisma.TrainingAttemptWhereInput> = {
  all: {},
  passed: { passed: true },
  failed: { passed: false },
  inProgress: { submittedAt: null },
};

const searched = (q?: string): Prisma.TrainingAttemptWhereInput =>
  q ? { email: { contains: q, mode: 'insensitive' } } : {};

/** What a course is made of: its settings on the training, its slides and questions, and the runs through it. */
@Injectable()
export class CourseRepository {
  constructor(private readonly prisma: PrismaService) {}

  findTraining(id: string): Promise<Training | null> {
    return this.prisma.db.training.findUnique({ where: { id } });
  }

  /** The training behind a public link, if the link is on. */
  findShared(token: string): Promise<Training | null> {
    return this.prisma.db.training.findFirst({ where: { shareToken: token, shareOn: true } });
  }

  saveSettings(id: string, data: { intro: string | null; passMark: number }): Promise<Training> {
    return this.prisma.db.training.update({ where: { id }, data });
  }

  setShare(id: string, data: { shareOn?: boolean; shareToken?: string }): Promise<Training> {
    return this.prisma.db.training.update({ where: { id }, data });
  }

  // Slides

  slides(trainingId: string): Promise<TrainingSlide[]> {
    return this.prisma.db.trainingSlide.findMany({
      where: { trainingId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  }

  countSlides(trainingId: string): Promise<number> {
    return this.prisma.db.trainingSlide.count({ where: { trainingId } });
  }

  /** Adds slides after the last one, in the order given. */
  async addSlides(trainingId: string, added: NewSlide[]): Promise<void> {
    const organizationId = currentOrganizationId();
    const start = await this.countSlides(trainingId);
    await this.prisma.db.trainingSlide.createMany({
      data: added.map((slide, index) => ({
        ...slide,
        trainingId,
        organizationId,
        position: start + index + 1,
      })),
    });
  }

  findSlide(trainingId: string, id: string): Promise<TrainingSlide | null> {
    return this.prisma.db.trainingSlide.findFirst({ where: { id, trainingId } });
  }

  async removeSlide(trainingId: string, id: string): Promise<void> {
    await this.prisma.db.trainingSlide.deleteMany({ where: { id, trainingId } });
    await this.renumberSlides(trainingId);
  }

  async orderSlides(trainingId: string, ids: string[]): Promise<void> {
    await Promise.all(
      ids.map((id, index) =>
        this.prisma.db.trainingSlide.updateMany({
          where: { id, trainingId },
          data: { position: index + 1 },
        }),
      ),
    );
  }

  private async renumberSlides(trainingId: string): Promise<void> {
    const rest = await this.slides(trainingId);
    await this.orderSlides(
      trainingId,
      rest.map((slide) => slide.id),
    );
  }

  // Questions

  questions(trainingId: string): Promise<TrainingQuestion[]> {
    return this.prisma.db.trainingQuestion.findMany({
      where: { trainingId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  }

  findQuestion(trainingId: string, id: string): Promise<TrainingQuestion | null> {
    return this.prisma.db.trainingQuestion.findFirst({ where: { id, trainingId } });
  }

  async addQuestion(trainingId: string, values: QuestionValues): Promise<TrainingQuestion> {
    const position = (await this.prisma.db.trainingQuestion.count({ where: { trainingId } })) + 1;
    return this.prisma.db.trainingQuestion.create({
      data: { ...values, trainingId, position, organizationId: currentOrganizationId() },
    });
  }

  updateQuestion(id: string, values: QuestionValues): Promise<TrainingQuestion> {
    return this.prisma.db.trainingQuestion.update({ where: { id }, data: values });
  }

  async removeQuestion(trainingId: string, id: string): Promise<void> {
    await this.prisma.db.trainingQuestion.deleteMany({ where: { id, trainingId } });
    const rest = await this.questions(trainingId);
    await this.orderQuestions(
      trainingId,
      rest.map((question) => question.id),
    );
  }

  async orderQuestions(trainingId: string, ids: string[]): Promise<void> {
    await Promise.all(
      ids.map((id, index) =>
        this.prisma.db.trainingQuestion.updateMany({
          where: { id, trainingId },
          data: { position: index + 1 },
        }),
      ),
    );
  }

  // Runs through the course

  /**
   * Starts the run for this email. An email has one, so a second request made at the same moment finds the first
   * instead of making another. Returns the run the email has, whichever request made it.
   */
  async startAttempt(data: {
    trainingId: string;
    email: string;
    personId: string | null;
    slidesTotal: number;
  }): Promise<TrainingAttempt> {
    await this.prisma.db.trainingAttempt.createMany({
      data: [{ ...data, organizationId: currentOrganizationId() }],
      skipDuplicates: true,
    });
    return this.prisma.db.trainingAttempt.findFirstOrThrow({
      where: { trainingId: data.trainingId, email: data.email },
    });
  }

  /**
   * Opens a run that fell short again, for another try. It is the same run, so the email still has one: the answers are
   * cleared and the slides already seen are kept.
   */
  reopenAttempt(attempt: TrainingAttempt, slidesTotal: number): Promise<TrainingAttempt> {
    return this.prisma.db.trainingAttempt.update({
      where: { id: attempt.id },
      data: {
        startedAt: new Date(),
        submittedAt: null,
        score: null,
        total: null,
        passed: null,
        answers: Prisma.DbNull,
        slidesTotal,
        slidesSeen: Math.min(attempt.slidesSeen, slidesTotal),
      },
    });
  }

  /** The run this email has, finished or not. */
  attemptOf(trainingId: string, email: string): Promise<TrainingAttempt | null> {
    return this.prisma.db.trainingAttempt.findFirst({ where: { trainingId, email } });
  }

  findAttempt(trainingId: string, id: string): Promise<TrainingAttempt | null> {
    return this.prisma.db.trainingAttempt.findFirst({ where: { id, trainingId } });
  }

  /** The count only ever goes up, and never past the number of slides. */
  async raiseSlidesSeen(attempt: TrainingAttempt, seen: number): Promise<TrainingAttempt> {
    const next = Math.min(Math.max(attempt.slidesSeen, seen), attempt.slidesTotal);
    if (next === attempt.slidesSeen) return attempt;
    return this.prisma.db.trainingAttempt.update({
      where: { id: attempt.id },
      data: { slidesSeen: next },
    });
  }

  submitAttempt(id: string, result: AttemptSubmission): Promise<TrainingAttempt> {
    return this.prisma.db.trainingAttempt.update({
      where: { id },
      data: {
        submittedAt: result.at,
        score: result.score,
        total: result.total,
        passed: result.passed,
        answers: result.answers as unknown as Prisma.InputJsonValue,
        personId: result.personId,
      },
    });
  }

  async attemptsPage(
    trainingId: string,
    query: AttemptsPage,
  ): Promise<{ rows: TrainingAttempt[]; total: number }> {
    const where = { trainingId, ...searched(query.q), ...WHERE_FILTER[query.filter] };
    const [rows, total] = await Promise.all([
      this.prisma.db.trainingAttempt.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.db.trainingAttempt.count({ where }),
    ]);
    return { rows, total };
  }

  async attemptCounts(trainingId: string, q?: string): Promise<AttemptCounts> {
    const count = (filter: AttemptFilter) =>
      this.prisma.db.trainingAttempt.count({
        where: { trainingId, ...searched(q), ...WHERE_FILTER[filter] },
      });
    const [all, passed, failed, inProgress] = await Promise.all([
      count('all'),
      count('passed'),
      count('failed'),
      count('inProgress'),
    ]);
    return { all, passed, failed, inProgress };
  }

  /** The names on the People list for these ids. */
  async personNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const people = await this.prisma.db.person.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(people.map((person) => [person.id, person.name]));
  }

  /** The name of the organisation, unless it has been closed. */
  async openOrganizationName(organizationId: string): Promise<string | null> {
    const row = await this.prisma.db.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, closedAt: true },
    });
    return row && !row.closedAt ? row.name : null;
  }
}
