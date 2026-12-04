import type { ControlPolicyResponse, ControlStatus } from './checklist.js';

/** What a piece of proof is: an address, a note, or a file kept in storage. */
export const EVIDENCE_KINDS = ['link', 'note', 'file'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/**
 * Whether a piece of proof is still being worked on, finished, or finished and accepted by a reviewer. A draft is kept
 * so others can finish it and does not count; final and approved proof both count.
 */
export const EVIDENCE_STATUSES = ['draft', 'final', 'approved'] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

/** What the person who adds or collects proof can choose. Approving is a reviewer's step, done on its own. */
export const EVIDENCE_WORKING_STATUSES = ['draft', 'final'] as const;
export type EvidenceWorkingStatus = (typeof EVIDENCE_WORKING_STATUSES)[number];

export const EVIDENCE_TITLE_MAX_LENGTH = 120;
export const EVIDENCE_NOTE_MAX_LENGTH = 2000;
export const EVIDENCE_URL_MAX_LENGTH = 2000;

/** The largest proof file, in bytes. */
export const EVIDENCE_FILE_MAX_BYTES = 25 * 1024 * 1024;
export const EVIDENCE_FILE_NAME_MAX_LENGTH = 120;

/** The file types accepted as proof, by extension. The API also checks the contents of each file. */
export const EVIDENCE_FILE_EXTENSIONS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'txt',
  'csv',
  'docx',
  'xlsx',
  'pptx',
  'zip',
] as const;
export type EvidenceFileExtension = (typeof EVIDENCE_FILE_EXTENSIONS)[number];

/** How long a download link works, in seconds. */
export const EVIDENCE_DOWNLOAD_SECONDS = 300;

/** From `GET /v1/storage`: whether files can be uploaded, and what is accepted. */
export interface StorageStatusResponse {
  enabled: boolean;
  maxBytes: number;
  /** File extensions, without the dot. */
  allowedTypes: string[];
}

/** From `GET .../evidence/:id/download`: a short-lived link to the file. */
export interface EvidenceDownloadResponse {
  url: string;
  /** ISO date and time the link stops working. */
  expiresAt: string;
}

/** How often proof has to be provided again. `once` never goes out of date. */
export const PROOF_FREQUENCIES = ['once', 'monthly', 'quarterly', 'yearly'] as const;
export type ProofFrequency = (typeof PROOF_FREQUENCIES)[number];

export const PROOF_TITLE_MAX_LENGTH = 120;
export const PROOF_DESCRIPTION_MAX_LENGTH = 600;

/** How long proof stays good, in days. `null` means for ever. */
export const PROOF_FRESH_DAYS: Readonly<Record<ProofFrequency, number | null>> = {
  once: null,
  monthly: 31,
  quarterly: 92,
  yearly: 366,
};

/**
 * Where a requirement stands: nothing yet, only drafts so far, final proof that is still good, or final proof that
 * is now out of date.
 */
export type ProofStatus = 'missing' | 'draft' | 'provided' | 'due';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Works out a requirement's status from when proof was last provided for it. */
export function proofStatus(
  lastProvidedAt: Date | null,
  frequency: ProofFrequency,
  now: Date,
): ProofStatus {
  if (!lastProvidedAt) return 'missing';
  const days = PROOF_FRESH_DAYS[frequency];
  if (days === null) return 'provided';
  return now.getTime() - lastProvidedAt.getTime() > days * DAY_MS ? 'due' : 'provided';
}

/**
 * A requirement's status from its newest final proof and how many drafts it has. A single draft makes it `draft`,
 * whatever final proof sits beside it, until that draft is marked final or removed.
 */
export function requirementStatus(
  lastFinalAt: Date | null,
  drafts: number,
  frequency: ProofFrequency,
  now: Date,
): ProofStatus {
  if (drafts > 0) return 'draft';
  return proofStatus(lastFinalAt, frequency, now);
}

/**
 * When proof is next needed, and whether that date has passed. After proof is given the frequency sets the date;
 * before that it is the due date the company chose, if any. `once` proof, once given, is never needed again.
 */
export function proofDue(
  lastProvidedAt: Date | null,
  frequency: ProofFrequency,
  dueDate: Date | null,
  now: Date,
): { dueOn: Date | null; overdue: boolean } {
  const days = PROOF_FRESH_DAYS[frequency];
  const dueOn = !lastProvidedAt
    ? dueDate
    : days === null
      ? null
      : new Date(lastProvidedAt.getTime() + days * DAY_MS);
  return { dueOn, overdue: dueOn !== null && dueOn.getTime() < now.getTime() };
}

/** One piece of proof attached to a control. */
export interface EvidenceResponse {
  id: string;
  kind: EvidenceKind;
  title: string;
  /** For a link. */
  url: string | null;
  /** For a note. */
  note: string | null;
  /** For a file. */
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  status: EvidenceStatus;
  addedByName: string;
  /** Who approved it, while it is approved. */
  approvedByName: string | null;
  /** ISO date and time it was approved, while it is approved. */
  approvedAt: string | null;
  /** The reviewer's latest comment, on approved proof or on proof sent back as a draft. */
  reviewNote: string | null;
  reviewedByName: string | null;
  /** ISO date and time of that comment. */
  reviewedAt: string | null;
  /** ISO date and time. */
  createdAt: string;
}

/** A thing the control needs proof of, with the proof given so far. */
export interface ProofRequirementResponse {
  id: string;
  title: string;
  /** What to collect, in a sentence or two. May be empty. */
  description: string;
  frequency: ProofFrequency;
  status: ProofStatus;
  /** The person who collects it, or null when the control's owner does. */
  assigneeId: string | null;
  /** YYYY-MM-DD the company set for the first proof, or null. */
  dueDate: string | null;
  /** ISO date and time proof is next needed, or null. */
  dueOn: string | null;
  /** True when that date has passed. */
  overdue: boolean;
  /** Newest first. */
  evidence: EvidenceResponse[];
}

/** The control a requirement is for, with only what its page shows. */
export interface RequirementControlResponse {
  id: string;
  title: string;
  description: string;
  status: ControlStatus;
  /** The framework and rule it sits under, to link back to them. */
  frameworkId: string;
  requirementId: string;
  policies: ControlPolicyResponse[];
}

/** One requirement on its own page, with the control it is for. */
export interface ProofRequirementDetailResponse {
  requirement: ProofRequirementResponse;
  control: RequirementControlResponse;
}

/** A requirement that was archived, kept so it can be brought back. */
export interface ArchivedRequirementResponse {
  id: string;
  title: string;
  frequency: ProofFrequency;
}

/** What a control's proof area shows besides its requirements: the archived ones and loose proof. */
export interface EvidenceListResponse {
  archived: ArchivedRequirementResponse[];
  /** Proof attached to the control that is not for any one requirement. */
  other: EvidenceResponse[];
}

/**
 * A link or note to attach as proof (files go up as a form). Give `proofRequirementId` for a requirement, or leave it
 * out. `status` is final unless it says draft.
 */
export type AddEvidenceRequest = (
  { kind: 'link'; title: string; url: string } | { kind: 'note'; title: string; note: string }
) & { proofRequirementId?: string; status?: EvidenceWorkingStatus };

/** Marks a piece of proof as a draft or as final, from `PUT .../evidence/:id/status`. */
export interface SetEvidenceStatusRequest {
  status: EvidenceWorkingStatus;
}

/** What a reviewer can decide about proof: accept it, or send it back to its author as a draft. */
export const REVIEW_DECISIONS = ['approve', 'request_changes'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const REVIEW_COMMENT_MAX_LENGTH = 1000;

/**
 * A review of several pieces of proof of one control at once, from `POST /v1/controls/:id/evidence/review`. Approving
 * takes final proof; asking for changes takes final or approved proof and needs a comment.
 */
export interface ReviewEvidenceRequest {
  decision: ReviewDecision;
  evidenceIds: string[];
  comment?: string;
}

/** Approves a piece of proof, or takes the approval back, from `PUT .../evidence/:id/approval`. */
export interface SetEvidenceApprovalRequest {
  approved: boolean;
}

/** What a company can change about a requirement. */
export interface SaveProofRequirementRequest {
  title: string;
  description: string;
  frequency: ProofFrequency;
  /** A person's id, or null for the control's owner. */
  assigneeId: string | null;
  /** YYYY-MM-DD, or null for no due date. */
  dueDate: string | null;
}

/** One requirement on the Evidence page, with the control it belongs to. */
export interface ProofItemResponse {
  id: string;
  title: string;
  frequency: ProofFrequency;
  status: ProofStatus;
  /** Provided, and every piece of proof that counts for it has been approved. */
  approved: boolean;
  controlId: string;
  controlTitle: string;
  /** The rule or group the control sits under, such as R6 or ORG. */
  ruleId: string;
  /** The job that owns the control. */
  ownerRole: string;
  /** Whoever holds that job, or null while it is vacant. */
  ownerName: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  /** ISO date and time proof is next needed, or null. */
  dueOn: string | null;
  overdue: boolean;
}

/** How many proof items the list shows on a page. */
export const PROOF_PAGE_SIZE = 25;

/**
 * The tabs of the proof list. Overdue is not a status: it cuts across missing, draft and due again. Approved is not
 * one either: it is the provided requirements whose proof has all been approved.
 */
export const PROOF_TABS = [
  'all',
  'overdue',
  'missing',
  'draft',
  'due',
  'provided',
  'approved',
] as const;
export type ProofTab = (typeof PROOF_TABS)[number];

/** How many items each tab would show for the current search and filters, so tabs and totals stay honest. */
export type ProofCounts = Record<ProofTab, number>;

/** One page of what needs proof, from `GET /v1/proof`. */
export interface ProofOverviewResponse {
  items: ProofItemResponse[];
  /** How many items the chosen tab shows across all pages. */
  total: number;
  page: number;
  pageSize: number;
  counts: ProofCounts;
  /** The rules that have something to prove, for the rule filter. */
  rules: string[];
  /** The control the list is narrowed to, when one was asked for. */
  control: { id: string; title: string; ruleId: string } | null;
}

/** One control on the Proof page, with the requirements the open tab shows under it. */
export interface ProofControlGroup {
  controlId: string;
  controlTitle: string;
  /** The rule or group the control sits under, such as R6 or ORG. */
  ruleId: string;
  /** The job that owns the control. */
  ownerRole: string;
  /** Whoever holds that job, or null while it is vacant. */
  ownerName: string | null;
  /** How all of its requirements stand under the current search and filters, whatever tab is open. */
  counts: ProofCounts;
  /** The requirements the open tab shows, most urgent first. */
  items: ProofItemResponse[];
}

/** One page of controls with their proof, from `GET /v1/proof/by-control`. */
export interface ProofByControlResponse {
  groups: ProofControlGroup[];
  /** How many controls the chosen tab shows across all pages. */
  total: number;
  page: number;
  pageSize: number;
  /** How many requirements each tab would hold, for the figures above the list. */
  counts: ProofCounts;
  /** How many controls each tab would hold, for the tab labels. */
  controlCounts: ProofCounts;
  /** The rules that have something to prove, for the rule filter. */
  rules: string[];
}
