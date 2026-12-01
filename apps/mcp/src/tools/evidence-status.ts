import {
  EVIDENCE_WORKING_STATUSES,
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_DECISIONS,
  type EvidenceResponse,
} from '@neeti-bharat/shared';
import { z } from 'zod';
import { defineTool } from '../tool.js';
import { id } from './fields.js';

const controlId = id('The control id from get_rule');
const evidenceId = id(
  'The evidence id from get_proof_requirement or list_control_evidence. Never guess one.',
);
const confirmed = z
  .boolean()
  .default(false)
  .describe('True only after the person has said yes to exactly this change.');

const ASK_FIRST =
  'Nothing was changed. Tell the person exactly what you are about to do to which proof, and ask if it is okay. Only if they say yes, call this again with confirmed true.';

const PERSON_DECIDES =
  'Do this only when the person asks for it, for the proof they name. Never do it on your own, and never for many items at once without listing each one first.';

export const evidenceStatusTools = [
  defineTool({
    name: 'set_evidence_status',
    title: 'Mark proof as draft or final',
    description: `Marks a piece of proof as a draft (still being worked on, does not count) or final (finished, counts). Approved proof cannot be changed until its approval is taken back with approve_evidence. Call it first without confirmed, which changes nothing, then again with confirmed true once the person says yes. ${PERSON_DECIDES}`,
    kind: 'change',
    input: { controlId, evidenceId, status: z.enum(EVIDENCE_WORKING_STATUSES), confirmed },
    run: async (args, api) =>
      args.confirmed
        ? api.put<EvidenceResponse>(
            `/controls/${args.controlId}/evidence/${args.evidenceId}/status`,
            { status: args.status },
          )
        : {
            willMark: { controlId: args.controlId, evidenceId: args.evidenceId, as: args.status },
            next: ASK_FIRST,
          },
  }),
  defineTool({
    name: 'approve_evidence',
    title: 'Approve proof, or take the approval back',
    description: `Approves a piece of final proof, which puts the name of whoever owns this connection's key and today's date on it as the approver, or takes an approval back (approved false). Only final proof can be approved, and the key must belong to an admin or an auditor. Approval is the reviewer's own decision: ask the person to say which proof they approve, and look at it before asking. Call it first without confirmed, which changes nothing, then again with confirmed true once the person says yes. ${PERSON_DECIDES}`,
    kind: 'change',
    input: { controlId, evidenceId, approved: z.boolean().default(true), confirmed },
    run: async (args, api) =>
      args.confirmed
        ? api.put<EvidenceResponse>(
            `/controls/${args.controlId}/evidence/${args.evidenceId}/approval`,
            { approved: args.approved },
          )
        : {
            willDo: {
              controlId: args.controlId,
              evidenceId: args.evidenceId,
              action: args.approved ? 'approve' : 'take back the approval of',
            },
            next: ASK_FIRST,
          },
  }),
  defineTool({
    name: 'review_evidence',
    title: 'Review proof: approve it or ask for changes',
    description: `A reviewer's decision on one or more pieces of proof of a control. Approve accepts final proof and puts the name of whoever owns this connection's key, and today's date, on each as the approver. Request changes sends final or approved proof back to its author as a draft with your comment, which is needed. The key must belong to an admin or an auditor. It is all or nothing: if one item cannot be reviewed, none is changed. Review is the person's own decision: look at the proof first (download_evidence), let them say what to approve or what to ask for, and use their words for the comment. Call it first without confirmed, which changes nothing, then again with confirmed true once the person says yes. ${PERSON_DECIDES}`,
    kind: 'change',
    input: {
      controlId,
      evidenceIds: z.array(evidenceId).min(1).max(100),
      decision: z.enum(REVIEW_DECISIONS),
      comment: z
        .string()
        .trim()
        .min(1)
        .max(REVIEW_COMMENT_MAX_LENGTH)
        .optional()
        .describe('Optional when approving. Required when asking for changes.'),
      confirmed,
    },
    run: async (args, api) => {
      if (args.decision === 'request_changes' && !args.comment) {
        throw new Error('Say what needs changing: asking for changes needs a comment.');
      }
      if (!args.confirmed) {
        return {
          willDo: {
            controlId: args.controlId,
            evidenceIds: args.evidenceIds,
            decision: args.decision,
            comment: args.comment ?? null,
          },
          next: ASK_FIRST,
        };
      }
      const { decision, evidenceIds, comment } = args;
      return api.post<EvidenceResponse[]>(`/controls/${args.controlId}/evidence/review`, {
        decision,
        evidenceIds,
        ...(comment && { comment }),
      });
    },
  }),
];
