import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  SLIDES_MAX,
  SLIDE_MAX_BYTES,
  type AttemptDetailResponse,
  type AttemptListResponse,
  type CourseResponse,
} from '@neeti-bharat/shared';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { actorOf } from '../../core/common/actor';
import { ZodValidationPipe } from '../../core/common/zod-validation.pipe';
import { Roles } from '../../core/org/roles.decorator';
import {
  BodyFirstTransactionInterceptor,
  TransactionAfterBody,
} from '../../core/prisma/transaction.interceptor';
import type { UploadedFile } from '../../frameworks/utils/evidence-file';
import {
  AddSlidesDto,
  CourseOrderDto,
  CourseShareDto,
  QuestionDto,
  SaveCourseDto,
  courseOrderSchema,
  courseShareSchema,
  listAttemptsSchema,
  questionSchema,
  saveCourseSchema,
  type CourseOrderInput,
  type CourseShareInput,
  type ListAttemptsQuery,
  type QuestionInput,
  type SaveCourseInput,
} from '../dto/course.dto';
import { CourseService } from '../services/course.service';

// Memory storage (multer's default): each image is checked and sent on in one step, and nothing is left on disk.
const UPLOAD = {
  limits: { fileSize: SLIDE_MAX_BYTES, files: SLIDES_MAX, fields: 5 },
  // Browsers send file names as UTF-8; multer would otherwise read them as Latin-1.
  defParamCharset: 'utf8',
};

@ApiTags('Training')
@ApiCookieAuth()
@Controller('trainings/:trainingId/course')
export class CourseController {
  constructor(private readonly service: CourseService) {}

  @Get()
  @Roles(['admin', 'auditor'])
  @ApiOperation({ summary: 'A training’s course: words, slides, questions and link' })
  get(@Param('trainingId') trainingId: string): Promise<CourseResponse> {
    return this.service.get(trainingId);
  }

  @Put()
  @Roles(['admin'])
  @ApiOperation({ summary: 'Change what people are told first and the pass mark (admin)' })
  @ApiBody({ type: SaveCourseDto })
  save(
    @Param('trainingId') trainingId: string,
    @Body(new ZodValidationPipe(saveCourseSchema)) body: SaveCourseInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.save(trainingId, body, actorOf(user));
  }

  @Put('share')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Turn the public link on or off (admin)' })
  @ApiBody({ type: CourseShareDto })
  share(
    @Param('trainingId') trainingId: string,
    @Body(new ZodValidationPipe(courseShareSchema)) body: CourseShareInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.setShare(trainingId, body, actorOf(user));
  }

  @Post('share/replace')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Replace the public link, so the old one stops working (admin)' })
  replaceLink(
    @Param('trainingId') trainingId: string,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.replaceLink(trainingId, actorOf(user));
  }

  @Post('slides')
  @Roles(['admin'])
  @TransactionAfterBody()
  @UseInterceptors(FilesInterceptor('files', SLIDES_MAX, UPLOAD), BodyFirstTransactionInterceptor)
  @ApiOperation({ summary: 'Add slide images after the last one (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AddSlidesDto })
  addSlides(
    @Param('trainingId') trainingId: string,
    @UploadedFiles() files: UploadedFile[] | undefined,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    // Multer sets this to an array; anything else is treated as no files, so the service answers FILE_REQUIRED.
    return this.service.addSlides(trainingId, Array.isArray(files) ? files : [], actorOf(user));
  }

  @Put('slides/order')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Put the slides in a new order (admin)' })
  @ApiBody({ type: CourseOrderDto })
  orderSlides(
    @Param('trainingId') trainingId: string,
    @Body(new ZodValidationPipe(courseOrderSchema)) body: CourseOrderInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.orderSlides(trainingId, body, actorOf(user));
  }

  @Delete('slides/:slideId')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Remove a slide (admin)' })
  removeSlide(
    @Param('trainingId') trainingId: string,
    @Param('slideId') slideId: string,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.removeSlide(trainingId, slideId, actorOf(user));
  }

  @Post('questions')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Add a question after the last one (admin)' })
  @ApiBody({ type: QuestionDto })
  addQuestion(
    @Param('trainingId') trainingId: string,
    @Body(new ZodValidationPipe(questionSchema)) body: QuestionInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.addQuestion(trainingId, body, actorOf(user));
  }

  @Put('questions/order')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Put the questions in a new order (admin)' })
  @ApiBody({ type: CourseOrderDto })
  orderQuestions(
    @Param('trainingId') trainingId: string,
    @Body(new ZodValidationPipe(courseOrderSchema)) body: CourseOrderInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.orderQuestions(trainingId, body, actorOf(user));
  }

  @Put('questions/:questionId')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Change a question (admin)' })
  @ApiBody({ type: QuestionDto })
  updateQuestion(
    @Param('trainingId') trainingId: string,
    @Param('questionId') questionId: string,
    @Body(new ZodValidationPipe(questionSchema)) body: QuestionInput,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.updateQuestion(trainingId, questionId, body, actorOf(user));
  }

  @Delete('questions/:questionId')
  @Roles(['admin'])
  @ApiOperation({ summary: 'Remove a question (admin)' })
  removeQuestion(
    @Param('trainingId') trainingId: string,
    @Param('questionId') questionId: string,
    @Session() { user }: UserSession,
  ): Promise<CourseResponse> {
    return this.service.removeQuestion(trainingId, questionId, actorOf(user));
  }

  @Get('attempts')
  @Roles(['admin', 'auditor'])
  @ApiOperation({ summary: 'One page of the runs through the course, newest first' })
  attempts(
    @Param('trainingId') trainingId: string,
    @Query(new ZodValidationPipe(listAttemptsSchema)) query: ListAttemptsQuery,
  ): Promise<AttemptListResponse> {
    return this.service.attempts(trainingId, query);
  }

  @Get('attempts/:attemptId')
  @Roles(['admin', 'auditor'])
  @ApiOperation({ summary: 'One run through the course, with every answer' })
  attempt(
    @Param('trainingId') trainingId: string,
    @Param('attemptId') attemptId: string,
  ): Promise<AttemptDetailResponse> {
    return this.service.attempt(trainingId, attemptId);
  }
}
