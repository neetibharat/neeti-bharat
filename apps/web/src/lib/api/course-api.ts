import type {
  AttemptDetailResponse,
  AttemptFilter,
  AttemptListResponse,
  CourseOrderRequest,
  CourseProgressResponse,
  CourseResponse,
  CourseResultResponse,
  PublicCourseResponse,
  PublicQuestionsResponse,
  PublicSlidesResponse,
  QuestionRequest,
  SaveCourseRequest,
  SetCourseShareRequest,
  SlideProgressRequest,
  StartCourseRequest,
  SubmitCourseRequest,
} from '@neeti-bharat/shared';
import { baseApi } from './base-api';
import { CHANGES } from './tags';

export interface AttemptsQuery {
  trainingId: string;
  q?: string;
  filter: AttemptFilter;
  page: number;
  limit: number;
}

/** The address of one course on the public link. The organisation and the secret are in the address. */
export interface PublicRef {
  organizationId: string;
  token: string;
}

const publicUrl = ({ organizationId, token }: PublicRef, path = ''): string =>
  `/public/training/${encodeURIComponent(organizationId)}/${encodeURIComponent(token)}${path}`;

const courseUrl = (trainingId: string, path = ''): string =>
  `/trainings/${trainingId}/course${path}`;

// Everything an admin changes here is also written to the activity log.

/** What an admin sets up: the words, the slides, the questions and the link, and the results. */
export const courseApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCourse: build.query<CourseResponse, string>({
      query: (trainingId) => courseUrl(trainingId),
      providesTags: ['Training'],
    }),
    saveCourse: build.mutation<CourseResponse, { trainingId: string } & SaveCourseRequest>({
      query: ({ trainingId, ...body }) => ({ url: courseUrl(trainingId), method: 'PUT', body }),
      invalidatesTags: [...CHANGES.training],
    }),
    setCourseShare: build.mutation<CourseResponse, { trainingId: string } & SetCourseShareRequest>({
      query: ({ trainingId, ...body }) => ({
        url: courseUrl(trainingId, '/share'),
        method: 'PUT',
        body,
      }),
      invalidatesTags: [...CHANGES.training],
    }),
    replaceCourseLink: build.mutation<CourseResponse, string>({
      query: (trainingId) => ({ url: courseUrl(trainingId, '/share/replace'), method: 'POST' }),
      invalidatesTags: [...CHANGES.training],
    }),
    getAttempts: build.query<AttemptListResponse, AttemptsQuery>({
      query: ({ trainingId, ...params }) => ({ url: courseUrl(trainingId, '/attempts'), params }),
      providesTags: ['Training'],
    }),
    getAttempt: build.query<AttemptDetailResponse, { trainingId: string; attemptId: string }>({
      query: ({ trainingId, attemptId }) => courseUrl(trainingId, `/attempts/${attemptId}`),
      providesTags: ['Training'],
    }),
  }),
});

/** The slides: adding images, taking one out, and the order. */
export const courseSlidesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // A multipart form: the browser sets the content type, with the boundary, itself.
    addCourseSlides: build.mutation<CourseResponse, { trainingId: string; files: File[] }>({
      query: ({ trainingId, files }) => {
        const body = new FormData();
        files.forEach((file) => body.append('files', file));
        return { url: courseUrl(trainingId, '/slides'), method: 'POST', body };
      },
      invalidatesTags: [...CHANGES.training],
    }),
    removeCourseSlide: build.mutation<CourseResponse, { trainingId: string; slideId: string }>({
      query: ({ trainingId, slideId }) => ({
        url: courseUrl(trainingId, `/slides/${slideId}`),
        method: 'DELETE',
      }),
      invalidatesTags: [...CHANGES.training],
    }),
  }),
});

/** The questions: adding, changing, removing and the order. */
export const courseQuestionsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    addCourseQuestion: build.mutation<CourseResponse, { trainingId: string } & QuestionRequest>({
      query: ({ trainingId, ...body }) => ({
        url: courseUrl(trainingId, '/questions'),
        method: 'POST',
        body,
      }),
      invalidatesTags: [...CHANGES.training],
    }),
    updateCourseQuestion: build.mutation<
      CourseResponse,
      { trainingId: string; questionId: string } & QuestionRequest
    >({
      query: ({ trainingId, questionId, ...body }) => ({
        url: courseUrl(trainingId, `/questions/${questionId}`),
        method: 'PUT',
        body,
      }),
      invalidatesTags: [...CHANGES.training],
    }),
    removeCourseQuestion: build.mutation<
      CourseResponse,
      { trainingId: string; questionId: string }
    >({
      query: ({ trainingId, questionId }) => ({
        url: courseUrl(trainingId, `/questions/${questionId}`),
        method: 'DELETE',
      }),
      invalidatesTags: [...CHANGES.training],
    }),
  }),
});

/** The order of the slides and of the questions. */
export const courseOrderApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    orderCourseSlides: build.mutation<CourseResponse, { trainingId: string } & CourseOrderRequest>({
      query: ({ trainingId, ...body }) => ({
        url: courseUrl(trainingId, '/slides/order'),
        method: 'PUT',
        body,
      }),
      invalidatesTags: [...CHANGES.training],
    }),
    orderCourseQuestions: build.mutation<
      CourseResponse,
      { trainingId: string } & CourseOrderRequest
    >({
      query: ({ trainingId, ...body }) => ({
        url: courseUrl(trainingId, '/questions/order'),
        method: 'PUT',
        body,
      }),
      invalidatesTags: [...CHANGES.training],
    }),
  }),
});

/** What someone opening the public link does. Nobody is signed in, and none of it is cached for the admin. */
export const publicCourseApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getPublicCourse: build.query<PublicCourseResponse, PublicRef>({
      query: (ref) => publicUrl(ref),
    }),
    startCourse: build.mutation<CourseProgressResponse, PublicRef & StartCourseRequest>({
      query: ({ organizationId, token, ...body }) => ({
        url: publicUrl({ organizationId, token }, '/start'),
        method: 'POST',
        body,
      }),
    }),
    // Addresses that expire, so they are asked for when needed and never kept.
    // A mutation only so that the questions are asked for once the slides are done, and never kept.
    submitCourse: build.mutation<
      CourseResultResponse,
      PublicRef & { attemptId: string } & SubmitCourseRequest
    >({
      query: ({ organizationId, token, attemptId, ...body }) => ({
        url: publicUrl({ organizationId, token }, `/attempts/${attemptId}/submit`),
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const {
  useGetCourseQuery,
  useSaveCourseMutation,
  useSetCourseShareMutation,
  useReplaceCourseLinkMutation,
  useGetAttemptsQuery,
  useGetAttemptQuery,
} = courseApi;

export const { useAddCourseSlidesMutation, useRemoveCourseSlideMutation } = courseSlidesApi;

export const { useOrderCourseSlidesMutation, useOrderCourseQuestionsMutation } = courseOrderApi;

export const {
  useAddCourseQuestionMutation,
  useUpdateCourseQuestionMutation,
  useRemoveCourseQuestionMutation,
} = courseQuestionsApi;

/** The steps after someone has started: the slides, noting each one seen, and the questions. */
export const publicStepsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getPublicSlides: build.mutation<PublicSlidesResponse, PublicRef>({
      query: (ref) => ({ url: publicUrl(ref, '/slides'), method: 'GET' }),
    }),
    saveSlideProgress: build.mutation<
      CourseProgressResponse,
      PublicRef & { attemptId: string } & SlideProgressRequest
    >({
      query: ({ organizationId, token, attemptId, ...body }) => ({
        url: publicUrl({ organizationId, token }, `/attempts/${attemptId}/progress`),
        method: 'PUT',
        body,
      }),
    }),
    getPublicQuestions: build.mutation<PublicQuestionsResponse, PublicRef & { attemptId: string }>({
      query: ({ attemptId, ...ref }) => ({
        url: publicUrl(ref, `/attempts/${attemptId}/questions`),
        method: 'GET',
      }),
    }),
  }),
});

export const { useGetPublicCourseQuery, useStartCourseMutation, useSubmitCourseMutation } =
  publicCourseApi;

export const {
  useGetPublicSlidesMutation,
  useSaveSlideProgressMutation,
  useGetPublicQuestionsMutation,
} = publicStepsApi;
