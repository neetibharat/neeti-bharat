import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  EVIDENCE_FILE_MAX_BYTES,
  type EvidenceDownloadResponse,
  type EvidenceListResponse,
  type EvidenceResponse,
} from '@neeti-bharat/shared';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { Roles } from '../../core/org/roles.decorator';
import { BillingService } from '../../billing/services/billing.service';
import { actorOf } from '../../core/common/actor';
import {
  BodyFirstTransactionInterceptor,
  TransactionAfterBody,
} from '../../core/prisma/transaction.interceptor';
import { ZodValidationPipe } from '../../core/common/zod-validation.pipe';
import {
  AddEvidenceDto,
  AddEvidenceFileDto,
  addEvidenceFileSchema,
  addEvidenceSchema,
  type AddEvidenceFileInput,
  type AddEvidenceInput,
  ReviewEvidenceDto,
  reviewEvidenceSchema,
  type ReviewEvidenceInput,
  SetEvidenceApprovalDto,
  setEvidenceApprovalSchema,
  type SetEvidenceApprovalInput,
  SetEvidenceStatusDto,
  setEvidenceStatusSchema,
  type SetEvidenceStatusInput,
} from '../dto/evidence.dto';
import { EvidenceService } from '../services/evidence.service';
import type { UploadedFile as Upload } from '../utils/evidence-file';

// Memory storage (multer's default): the file is checked and sent on in one step, and nothing is left on disk.
const UPLOAD = {
  limits: { fileSize: EVIDENCE_FILE_MAX_BYTES, files: 1, fields: 5 },
  // Browsers send file names as UTF-8; multer would otherwise read them as Latin-1.
  defParamCharset: 'utf8',
};

@ApiTags('Frameworks')
@ApiCookieAuth()
@Controller('controls/:controlId/evidence')
export class EvidenceController {
  constructor(
    private readonly service: EvidenceService,
    private readonly billing: BillingService,
  ) {}

  @Get()
  @Roles(['admin', 'member', 'auditor'])
  @ApiOperation({ summary: 'The proof attached to a control, newest first' })
  list(@Param('controlId') controlId: string): Promise<EvidenceListResponse> {
    return this.service.list(controlId);
  }

  @Post()
  @Roles(['admin', 'member'])
  @ApiOperation({
    summary: 'Attach a link or a note as proof (admin and member). Files go to POST .../files',
  })
  @ApiBody({ type: AddEvidenceDto })
  add(
    @Param('controlId') controlId: string,
    @Body(new ZodValidationPipe(addEvidenceSchema)) body: AddEvidenceInput,
    @Session() session: UserSession,
  ): Promise<EvidenceResponse> {
    return this.service.add(controlId, body, actorOf(session.user));
  }

  @Post('files')
  @Roles(['admin', 'member'])
  @TransactionAfterBody()
  @UseInterceptors(FileInterceptor('file', UPLOAD), BodyFirstTransactionInterceptor)
  @ApiOperation({ summary: 'Attach a file as proof (admin and member)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AddEvidenceFileDto })
  async addFile(
    @Param('controlId') controlId: string,
    @UploadedFile() file: Upload | undefined,
    @Body(new ZodValidationPipe(addEvidenceFileSchema)) body: AddEvidenceFileInput,
    @Session() session: UserSession,
  ): Promise<EvidenceResponse> {
    await this.billing.assertStorageFree(file?.buffer.length ?? 0);
    return this.service.addFile(controlId, body, file, actorOf(session.user));
  }

  @Get(':evidenceId/download')
  @Roles(['admin', 'member', 'auditor'])
  @ApiOperation({ summary: 'A link that downloads a proof file, valid for five minutes' })
  download(
    @Param('controlId') controlId: string,
    @Param('evidenceId') evidenceId: string,
  ): Promise<EvidenceDownloadResponse> {
    return this.service.download(controlId, evidenceId);
  }

  @Put(':evidenceId/status')
  @Roles(['admin', 'member'])
  @ApiOperation({
    summary:
      'Mark a piece of proof as a draft or as final. Only final proof counts as provided (admin and member)',
  })
  @ApiBody({ type: SetEvidenceStatusDto })
  setStatus(
    @Param('controlId') controlId: string,
    @Param('evidenceId') evidenceId: string,
    @Body(new ZodValidationPipe(setEvidenceStatusSchema)) body: SetEvidenceStatusInput,
    @Session() session: UserSession,
  ): Promise<EvidenceResponse> {
    return this.service.setStatus(controlId, evidenceId, body, actorOf(session.user));
  }

  // Declared before the `:evidenceId` routes, which would otherwise take "review" for an id.
  @Post('review')
  @Roles(['admin', 'auditor'])
  @ApiOperation({
    summary:
      'Approve several pieces of proof of a control, or send them back as drafts with a comment. All or nothing (admin and auditor)',
  })
  @ApiBody({ type: ReviewEvidenceDto })
  review(
    @Param('controlId') controlId: string,
    @Body(new ZodValidationPipe(reviewEvidenceSchema)) body: ReviewEvidenceInput,
    @Session() session: UserSession,
  ): Promise<EvidenceResponse[]> {
    return this.service.review(controlId, body, actorOf(session.user));
  }

  @Put(':evidenceId/approval')
  @Roles(['admin', 'auditor'])
  @ApiOperation({
    summary:
      'Approve a piece of final proof, or take the approval back. The only change an auditor may make (admin and auditor)',
  })
  @ApiBody({ type: SetEvidenceApprovalDto })
  setApproval(
    @Param('controlId') controlId: string,
    @Param('evidenceId') evidenceId: string,
    @Body(new ZodValidationPipe(setEvidenceApprovalSchema)) body: SetEvidenceApprovalInput,
    @Session() session: UserSession,
  ): Promise<EvidenceResponse> {
    return this.service.setApproval(controlId, evidenceId, body, actorOf(session.user));
  }

  @Delete(':evidenceId')
  @HttpCode(204)
  @Roles(['admin', 'member'])
  @ApiOperation({
    summary:
      'Remove a piece of proof. Removing the last one sends a done control back to in progress (admin and member)',
  })
  remove(
    @Param('controlId') controlId: string,
    @Param('evidenceId') evidenceId: string,
    @Session() session: UserSession,
  ): Promise<void> {
    return this.service.remove(controlId, evidenceId, actorOf(session.user));
  }
}
