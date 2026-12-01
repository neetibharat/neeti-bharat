import { Injectable } from '@nestjs/common';
import { orgOwned } from '../../core/org/keys';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { Evidence, EvidenceKind, EvidenceStatus } from '../../generated/prisma/client';

export interface NewEvidence {
  controlId: string;
  proofRequirementId: string | null;
  kind: EvidenceKind;
  status: EvidenceStatus;
  title: string;
  url: string | null;
  note: string | null;
  /** For a file: where it is kept, and what it is. */
  file?: { key: string; name: string; size: number; type: string; sha256: string };
  addedById: string;
  addedByName: string;
}

/** A reviewer's decision about one piece of proof. */
export interface Review {
  byName: string;
  at: Date;
  comment: string | null;
}

const NO_REVIEW = { reviewNote: null, reviewedByName: null, reviewedAt: null };

const reviewColumns = (review: Review) => ({
  reviewNote: review.comment,
  reviewedByName: review.byName,
  reviewedAt: review.at,
});

@Injectable()
export class EvidenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** General proof: attached to the control, not to a requirement, or to one that has since been archived. Newest first. */
  findGeneral(controlId: string): Promise<Evidence[]> {
    return this.prisma.db.evidence.findMany({
      where: {
        controlId,
        OR: [{ proofRequirementId: null }, { proofRequirement: { archivedAt: { not: null } } }],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** The newest proof of this requirement that was added by this adder under this title. */
  latestBy(requirementId: string, addedById: string, title: string): Promise<Evidence | null> {
    return this.prisma.db.evidence.findFirst({
      where: { proofRequirementId: requirementId, addedById, title },
      orderBy: { createdAt: 'desc' },
    });
  }

  findOne(id: string, controlId: string): Promise<Evidence | null> {
    return this.prisma.db.evidence.findFirst({ where: { id, controlId } });
  }

  create({ file, ...data }: NewEvidence): Promise<Evidence> {
    const fileColumns = file && {
      fileKey: file.key,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      fileSha256: file.sha256,
    };
    return this.prisma.db.evidence.create({ data: { ...data, ...fileColumns, ...orgOwned() } });
  }

  /** The author marks proof draft or final. Marking it again settles whatever the reviewer asked for. */
  setStatus(id: string, status: EvidenceStatus): Promise<Evidence> {
    return this.prisma.db.evidence.update({ where: { id }, data: { status, ...NO_REVIEW } });
  }

  /** Records who approved a piece of proof, and when, with the reviewer's comment if there is one. */
  approve(id: string, review: Review): Promise<Evidence> {
    return this.prisma.db.evidence.update({
      where: { id },
      data: {
        status: 'approved',
        approvedByName: review.byName,
        approvedAt: review.at,
        ...reviewColumns(review),
      },
    });
  }

  /** Sends proof back to its author as a draft, with what needs changing. Any approval is cleared. */
  requestChanges(id: string, review: Review): Promise<Evidence> {
    return this.prisma.db.evidence.update({
      where: { id },
      data: { status: 'draft', approvedByName: null, approvedAt: null, ...reviewColumns(review) },
    });
  }

  /** Takes an approval back: the proof is final again, and nobody is named as its approver or reviewer. */
  unapprove(id: string): Promise<Evidence> {
    return this.prisma.db.evidence.update({
      where: { id },
      data: { status: 'final', approvedByName: null, approvedAt: null, ...NO_REVIEW },
    });
  }

  delete(id: string): Promise<Evidence> {
    return this.prisma.db.evidence.delete({ where: { id } });
  }
}
