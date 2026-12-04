import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EVIDENCE_NOTE_MAX_LENGTH,
  EVIDENCE_WORKING_STATUSES,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_DECISIONS,
  EVIDENCE_TITLE_MAX_LENGTH,
  EVIDENCE_URL_MAX_LENGTH,
  type AddEvidenceRequest,
  type ReviewEvidenceRequest,
  type SetEvidenceApprovalRequest,
  type SetEvidenceStatusRequest,
} from '@neeti-bharat/shared';
import { z } from 'zod';

const title = z.string().trim().min(1).max(EVIDENCE_TITLE_MAX_LENGTH);

/** A web address people can open. Anything else, such as a javascript: link, is refused. */
const webAddress = z
  .string()
  .trim()
  .max(EVIDENCE_URL_MAX_LENGTH)
  .refine((value) => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  });

const status = z.enum(EVIDENCE_WORKING_STATUSES);

const forRequirement = {
  proofRequirementId: z.string().min(1).optional(),
  status: status.optional(),
};

/** A form field left empty counts as not sent. */
const blankAsMissing = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

export const addEvidenceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('link'), title, url: webAddress, ...forRequirement }),
  z.object({
    kind: z.literal('note'),
    title,
    note: z.string().trim().min(1).max(EVIDENCE_NOTE_MAX_LENGTH),
    ...forRequirement,
  }),
]) satisfies z.ZodType<AddEvidenceRequest>;

export type AddEvidenceInput = z.output<typeof addEvidenceSchema>;

/** The text fields sent beside the file. The title defaults to the file name. */
export const addEvidenceFileSchema = z.object({
  title: blankAsMissing(title),
  proofRequirementId: blankAsMissing(z.string().min(1)),
  status: blankAsMissing(status),
});

export type AddEvidenceFileInput = z.output<typeof addEvidenceFileSchema>;

export const setEvidenceStatusSchema = z.object({
  status,
}) satisfies z.ZodType<SetEvidenceStatusRequest>;

export type SetEvidenceStatusInput = z.output<typeof setEvidenceStatusSchema>;

export const setEvidenceApprovalSchema = z.object({
  approved: z.boolean(),
}) satisfies z.ZodType<SetEvidenceApprovalRequest>;

export type SetEvidenceApprovalInput = z.output<typeof setEvidenceApprovalSchema>;

export const reviewEvidenceSchema = z
  .object({
    decision: z.enum(REVIEW_DECISIONS),
    evidenceIds: z.array(z.string().min(1)).min(1).max(100),
    comment: blankAsMissing(z.string().trim().min(1).max(REVIEW_COMMENT_MAX_LENGTH)),
  })
  .refine((review) => review.decision === 'approve' || review.comment !== undefined, {
    message: 'Say what needs changing',
    path: ['comment'],
  }) satisfies z.ZodType<ReviewEvidenceRequest>;

export type ReviewEvidenceInput = z.output<typeof reviewEvidenceSchema>;

// Swagger reads the request shape from this class; validation uses the schema above.
export class AddEvidenceDto {
  @ApiProperty({ enum: ['link', 'note'] })
  kind!: string;

  @ApiProperty({ maxLength: EVIDENCE_TITLE_MAX_LENGTH })
  title!: string;

  @ApiPropertyOptional({ description: 'For a link: an http or https address' })
  url?: string;

  @ApiPropertyOptional({ description: 'For a note: the proof itself' })
  note?: string;

  @ApiPropertyOptional({
    description: 'The proof requirement this is for. Leave out for general proof.',
  })
  proofRequirementId?: string;

  @ApiPropertyOptional({
    enum: EVIDENCE_WORKING_STATUSES,
    description: 'Final unless it says draft',
  })
  status?: string;
}

export class SetEvidenceStatusDto {
  @ApiProperty({ enum: EVIDENCE_WORKING_STATUSES })
  status!: string;
}

export class ReviewEvidenceDto {
  @ApiProperty({ enum: REVIEW_DECISIONS })
  decision!: string;

  @ApiProperty({ type: [String], description: 'The proof reviewed, all on this control' })
  evidenceIds!: string[];

  @ApiPropertyOptional({
    maxLength: REVIEW_COMMENT_MAX_LENGTH,
    description: 'Optional when approving. Required when asking for changes.',
  })
  comment?: string;
}

export class SetEvidenceApprovalDto {
  @ApiProperty({ description: 'True to approve, false to take the approval back' })
  approved!: boolean;
}

export class AddEvidenceFileDto {
  @ApiProperty({ type: 'string', format: 'binary', description: 'The file to attach' })
  file!: unknown;

  @ApiPropertyOptional({
    maxLength: EVIDENCE_TITLE_MAX_LENGTH,
    description: 'Defaults to the file name',
  })
  title?: string;

  @ApiPropertyOptional({
    description: 'The proof requirement this is for. Leave out for general proof.',
  })
  proofRequirementId?: string;

  @ApiPropertyOptional({
    enum: EVIDENCE_WORKING_STATUSES,
    description: 'Final unless it says draft',
  })
  status?: string;
}
