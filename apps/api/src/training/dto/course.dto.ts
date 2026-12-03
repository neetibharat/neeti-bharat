import { ApiProperty } from '@nestjs/swagger';
import {
  ATTEMPT_FILTERS,
  COURSE_EMAIL_MAX_LENGTH,
  COURSE_INTRO_MAX_LENGTH,
  QUESTION_OPTIONS_MAX,
  QUESTION_OPTIONS_MIN,
  QUESTION_OPTION_MAX_LENGTH,
  QUESTION_TEXT_MAX_LENGTH,
  SLIDES_MAX,
  TRAINING_PAGE_SIZE,
} from '@neeti-bharat/shared';
import { z } from 'zod';

export const saveCourseSchema = z.object({
  intro: z
    .string()
    .trim()
    .max(COURSE_INTRO_MAX_LENGTH)
    .transform((value) => value || null)
    .nullable(),
  passMark: z.number().int().min(1).max(100),
});

export const courseShareSchema = z.object({ on: z.boolean() });

const option = z.string().trim().min(1).max(QUESTION_OPTION_MAX_LENGTH);

export const questionSchema = z
  .object({
    text: z.string().trim().min(1).max(QUESTION_TEXT_MAX_LENGTH),
    options: z.array(option).min(QUESTION_OPTIONS_MIN).max(QUESTION_OPTIONS_MAX),
    correctIndex: z.number().int().min(0),
  })
  .refine((value) => value.correctIndex < value.options.length);

export const courseOrderSchema = z.object({
  ids: z.array(z.string().min(1)).max(SLIDES_MAX),
});

export const listAttemptsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  filter: z.enum(ATTEMPT_FILTERS).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(TRAINING_PAGE_SIZE),
});

export const startCourseSchema = z.object({
  email: z.string().trim().toLowerCase().max(COURSE_EMAIL_MAX_LENGTH).pipe(z.email()),
});

export const slideProgressSchema = z.object({ seen: z.number().int().min(0).max(SLIDES_MAX) });

export const submitCourseSchema = z.object({
  answers: z
    .array(z.object({ questionId: z.string().min(1), choice: z.number().int().min(0) }))
    .max(200),
});

export type SaveCourseInput = z.output<typeof saveCourseSchema>;
export type CourseShareInput = z.output<typeof courseShareSchema>;
export type QuestionInput = z.output<typeof questionSchema>;
export type CourseOrderInput = z.output<typeof courseOrderSchema>;
export type ListAttemptsQuery = z.output<typeof listAttemptsSchema>;
export type StartCourseInput = z.output<typeof startCourseSchema>;
export type SlideProgressInput = z.output<typeof slideProgressSchema>;
export type SubmitCourseInput = z.output<typeof submitCourseSchema>;

// Swagger reads the request shapes from these classes; validation uses the schemas above.
export class SaveCourseDto {
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'What people are told before they start',
  })
  intro!: string | null;

  @ApiProperty({ example: 80, description: 'Percent of the questions that must be right' })
  passMark!: number;
}

export class CourseShareDto {
  @ApiProperty({ description: 'Whether the public link works' })
  on!: boolean;
}

export class QuestionDto {
  @ApiProperty()
  text!: string;

  @ApiProperty({ type: [String] })
  options!: string[];

  @ApiProperty({ description: 'Which option is right, counting from 0' })
  correctIndex!: number;
}

export class CourseOrderDto {
  @ApiProperty({ type: [String] })
  ids!: string[];
}

export class StartCourseDto {
  @ApiProperty({ example: 'asha@company.in' })
  email!: string;
}

export class SlideProgressDto {
  @ApiProperty({ description: 'How many slides they have seen so far' })
  seen!: number;
}

export class SubmitCourseDto {
  @ApiProperty({ description: 'One entry per question: its id and the option picked' })
  answers!: { questionId: string; choice: number }[];
}

export class AddSlidesDto {
  @ApiProperty({ type: 'array', items: { type: 'string', format: 'binary' } })
  files!: unknown[];
}
