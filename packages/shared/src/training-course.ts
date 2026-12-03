export const COURSE_INTRO_MAX_LENGTH = 2000;
export const QUESTION_TEXT_MAX_LENGTH = 500;
export const QUESTION_OPTION_MAX_LENGTH = 300;
export const QUESTION_OPTIONS_MIN = 2;
export const QUESTION_OPTIONS_MAX = 6;
export const COURSE_PASS_MARK_DEFAULT = 80;
export const COURSE_EMAIL_MAX_LENGTH = 254;

/** Slides are images: nothing else is taken, and each is small enough to load at once. */
export const SLIDE_MAX_BYTES = 5 * 1024 * 1024;
export const SLIDES_MAX = 100;
export const SLIDE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const;
export type SlideExtension = (typeof SLIDE_EXTENSIONS)[number];

/** How long the address of a slide image works. Long enough for one sitting. */
export const SLIDE_LINK_SECONDS = 2 * 60 * 60;

export interface CourseSlideResponse {
  id: string;
  position: number;
  fileName: string;
  /** A temporary address of the image, for the preview. */
  url: string;
}

export interface CourseQuestionResponse {
  id: string;
  position: number;
  text: string;
  options: string[];
  /** Which option is right, counting from 0. */
  correctIndex: number;
}

/** A training's course: what people are told, the slides, the questions, and the public link. */
export interface CourseResponse {
  trainingId: string;
  name: string;
  intro: string | null;
  /** The share of the questions, in percent, that has to be right to pass. */
  passMark: number;
  /** Whether the public link works. */
  shareOn: boolean;
  /** The path of the public link, such as `/learn/<organisation>/<secret>`. Missing until the link was first turned on. */
  sharePath: string | null;
  slides: CourseSlideResponse[];
  questions: CourseQuestionResponse[];
  /** Whether people can take it: at least one slide and one question. */
  ready: boolean;
}

export interface SaveCourseRequest {
  intro: string | null;
  passMark: number;
}

export interface SetCourseShareRequest {
  on: boolean;
}

export interface QuestionRequest {
  text: string;
  options: string[];
  correctIndex: number;
}

/** The ids of the slides, or of the questions, in the order they should show. */
export interface CourseOrderRequest {
  ids: string[];
}

/** One run through the course, as a row of the results. */
export interface AttemptRowResponse {
  id: string;
  email: string;
  /** The name on the People list, when the email is on it. */
  personName: string | null;
  startedAt: string;
  /** Missing while they are still on the slides or the questions. */
  submittedAt: string | null;
  slidesSeen: number;
  slidesTotal: number;
  score: number | null;
  total: number | null;
  passed: boolean | null;
}

export interface AttemptAnswerResponse {
  question: string;
  options: string[];
  /** The option they picked, counting from 0. */
  chosenIndex: number;
  correctIndex: number;
}

/** One run with every answer, for the person reading the results. */
export interface AttemptDetailResponse extends AttemptRowResponse {
  answers: AttemptAnswerResponse[];
}

export const ATTEMPT_FILTERS = ['all', 'passed', 'failed', 'inProgress'] as const;
export type AttemptFilter = (typeof ATTEMPT_FILTERS)[number];

/** How many runs each tab holds, for the current search. */
export type AttemptCounts = Record<AttemptFilter, number>;

export interface AttemptListResponse {
  attempts: AttemptRowResponse[];
  total: number;
  page: number;
  pageSize: number;
  counts: AttemptCounts;
}

/** What someone opening the public link first sees. */
export interface PublicCourseResponse {
  organizationName: string;
  name: string;
  about: string | null;
  intro: string | null;
  slideCount: number;
  questionCount: number;
  passMark: number;
  ready: boolean;
}

export interface StartCourseRequest {
  email: string;
}

/** Where a person is in the course. A person who comes back carries on from here. */
export interface CourseProgressResponse {
  attemptId: string;
  slidesSeen: number;
  slidesTotal: number;
  /** The day they last passed it, if they have before. */
  passedOn: string | null;
}

export interface SlideProgressRequest {
  /** How many slides they have seen so far. It only ever goes up. */
  seen: number;
}

export interface PublicSlidesResponse {
  urls: string[];
}

/** A question as the person taking the course sees it: the right answer is not in it. */
export interface PublicQuestionResponse {
  id: string;
  text: string;
  options: string[];
}

export interface PublicQuestionsResponse {
  questions: PublicQuestionResponse[];
}

export interface CourseAnswerRequest {
  questionId: string;
  choice: number;
}

export interface SubmitCourseRequest {
  answers: CourseAnswerRequest[];
}

export interface CourseResultResponse {
  score: number;
  total: number;
  /** The share right, in percent. */
  percent: number;
  passMark: number;
  passed: boolean;
}
