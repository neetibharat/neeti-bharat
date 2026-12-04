import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  CourseProgressResponse,
  CourseResultResponse,
  PublicCourseResponse,
  PublicQuestionsResponse,
  PublicSlidesResponse,
} from '@neeti-bharat/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../../core/common/zod-validation.pipe';
import { NoOrganization } from '../../core/org/roles.decorator';
import {
  SlideProgressDto,
  StartCourseDto,
  SubmitCourseDto,
  slideProgressSchema,
  startCourseSchema,
  submitCourseSchema,
  type SlideProgressInput,
  type StartCourseInput,
  type SubmitCourseInput,
} from '../dto/course.dto';
import { PublicCourseService } from '../services/public-course.service';

/** What the public link opens. No one is signed in: the organisation and the secret in the address are the key. */
@ApiTags('Training')
@AllowAnonymous()
// A signed-in person opening the link is a visitor like anyone else, whatever organisations they belong to.
@NoOrganization()
@Controller('public/training/:organizationId/:token')
export class PublicCourseController {
  constructor(private readonly service: PublicCourseService) {}

  @Get()
  @ApiOperation({ summary: 'What the course is about, before anyone starts it' })
  course(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
  ): Promise<PublicCourseResponse> {
    return this.service.course(organizationId, token);
  }

  @Post('start')
  @HttpCode(200)
  @ApiOperation({ summary: 'Start the course with an email, or carry on where it was left' })
  @ApiBody({ type: StartCourseDto })
  start(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
    @Body(new ZodValidationPipe(startCourseSchema)) body: StartCourseInput,
  ): Promise<CourseProgressResponse> {
    return this.service.start(organizationId, token, body);
  }

  @Get('slides')
  @ApiOperation({ summary: 'Short-lived addresses of the slide images, in order' })
  slides(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
  ): Promise<PublicSlidesResponse> {
    return this.service.slides(organizationId, token);
  }

  @Put('attempts/:attemptId/progress')
  @ApiOperation({ summary: 'Note how many slides have been seen' })
  @ApiBody({ type: SlideProgressDto })
  progress(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
    @Param('attemptId') attemptId: string,
    @Body(new ZodValidationPipe(slideProgressSchema)) body: SlideProgressInput,
  ): Promise<CourseProgressResponse> {
    return this.service.progress(organizationId, token, attemptId, body);
  }

  @Get('attempts/:attemptId/questions')
  @ApiOperation({ summary: 'The questions, once every slide has been seen' })
  questions(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
    @Param('attemptId') attemptId: string,
  ): Promise<PublicQuestionsResponse> {
    return this.service.questions(organizationId, token, attemptId);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the answers and get the result' })
  @ApiBody({ type: SubmitCourseDto })
  submit(
    @Param('organizationId') organizationId: string,
    @Param('token') token: string,
    @Param('attemptId') attemptId: string,
    @Body(new ZodValidationPipe(submitCourseSchema)) body: SubmitCourseInput,
  ): Promise<CourseResultResponse> {
    return this.service.submit(organizationId, token, attemptId, body, new Date());
  }
}
