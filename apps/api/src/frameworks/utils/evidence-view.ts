import {
  proofDue,
  requirementStatus,
  type EvidenceResponse,
  type ProofRequirementResponse,
} from '@neeti-bharat/shared';
import type { Evidence } from '../../generated/prisma/client';
import type { RequirementWithEvidence } from '../repositories/proof-requirement.repository';
import { day, iso, lastProvided } from './dates';

/** The file's name, size and type. Its place in storage stays on the server. */
const fileView = (row: Evidence): Pick<EvidenceResponse, 'fileName' | 'fileSize' | 'fileType'> =>
  row.kind === 'file'
    ? { fileName: row.fileName!, fileSize: row.fileSize!, fileType: row.fileType! }
    : {};

export const evidenceView = (row: Evidence): EvidenceResponse => ({
  id: row.id,
  kind: row.kind,
  status: row.status,
  title: row.title,
  url: row.url,
  note: row.note,
  ...fileView(row),
  addedByName: row.addedByName,
  approvedByName: row.approvedByName,
  approvedAt: iso(row.approvedAt),
  reviewNote: row.reviewNote,
  reviewedByName: row.reviewedByName,
  reviewedAt: iso(row.reviewedAt),
  createdAt: iso(row.createdAt)!,
});

/** One requirement with its proof, who collects it, and whether the proof is in, still good, and on time. */
export function requirementView(row: RequirementWithEvidence, now: Date): ProofRequirementResponse {
  const counting = row.evidence.filter((proof) => proof.status !== 'draft');
  const last = lastProvided(counting);
  const due = proofDue(last, row.frequency, row.dueDate, now);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    frequency: row.frequency,
    status: requirementStatus(last, row.evidence.length - counting.length, row.frequency, now),
    assigneeId: row.assignee ? row.assignee.id : null,
    dueDate: day(row.dueDate),
    dueOn: iso(due.dueOn),
    overdue: due.overdue,
    evidence: row.evidence.map(evidenceView),
  };
}
