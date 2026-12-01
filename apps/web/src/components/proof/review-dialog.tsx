'use client';

import { IconChecklist } from '@tabler/icons-react';
import {
  REVIEW_COMMENT_MAX_LENGTH,
  type EvidenceResponse,
  type ReviewDecision,
} from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Badge } from '@/components/base/badge/badge';
import { Button } from '@/components/base/button/button';
import { Checkbox } from '@/components/base/checkbox/checkbox';
import { Modal } from '@/components/base/modal/modal';
import { Textarea } from '@/components/base/textarea/textarea';
import { useReviewEvidenceMutation } from '@/lib/api/evidence-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

/**
 * One button for reviewing a requirement's proof: tick what you looked at, add a comment, then approve it all or send
 * it back for changes. Only proof marked final or approved can be reviewed, so a requirement with none has no button.
 */
export function ReviewButton({
  controlId,
  evidence,
}: {
  controlId: string;
  evidence: EvidenceResponse[];
}) {
  const t = useTranslations('frameworks.evidence');
  const reviewable = evidence.filter((item) => item.status !== 'draft');
  if (reviewable.length === 0) return null;

  return (
    <Modal
      size="lg"
      title={t('reviewTitle')}
      description={t('reviewDescription')}
      trigger={
        <Button color="secondary" size="sm" iconLeading={IconChecklist}>
          {t('review')}
        </Button>
      }
    >
      {(close) => <ReviewForm controlId={controlId} items={reviewable} onDone={close} />}
    </Modal>
  );
}

/** What is ticked and written, and sending the review. A request for changes needs a comment. */
function useReview(controlId: string, items: EvidenceResponse[], onDone: () => void) {
  const [review, { isLoading, error }] = useReviewEvidenceMutation();
  const [picked, setPicked] = useState(
    () => new Set(items.filter((item) => item.status === 'final').map((item) => item.id)),
  );
  const [comment, setComment] = useState('');

  async function send(decision: ReviewDecision) {
    const result = await review({
      controlId,
      decision,
      evidenceIds: [...picked],
      ...(comment.trim() && { comment: comment.trim() }),
    });
    if (!('error' in result)) onDone();
  }

  const toggle = (id: string, on: boolean) =>
    setPicked((now) => new Set(on ? [...now, id] : [...now].filter((other) => other !== id)));

  return { picked, toggle, comment, setComment, send, isLoading, error };
}

function ReviewForm(props: { controlId: string; items: EvidenceResponse[]; onDone: () => void }) {
  const t = useTranslations('frameworks.evidence');
  const errorMessage = useErrorMessage();
  const state = useReview(props.controlId, props.items, props.onDone);

  return (
    <div className="flex flex-col gap-4">
      <PickList items={props.items} picked={state.picked} onChange={state.toggle} />
      <Textarea
        label={t('reviewComment')}
        hint={t('reviewCommentHint')}
        value={state.comment}
        onChange={state.setComment}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
        rows={3}
      />
      {state.error ? <Alert tone="error">{errorMessage(state.error)}</Alert> : null}
      <DecisionButtons state={state} onCancel={props.onDone} />
    </div>
  );
}

function DecisionButtons(props: { state: ReturnType<typeof useReview>; onCancel: () => void }) {
  const t = useTranslations('frameworks.evidence');
  const { state } = props;
  const hasPicks = state.picked.size > 0;

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button color="secondary" onPress={props.onCancel}>
        {t('form.cancel')}
      </Button>
      <Button
        color="secondary"
        isDisabled={!hasPicks || state.comment.trim() === ''}
        isLoading={state.isLoading}
        onPress={() => state.send('request_changes')}
      >
        {t('requestChanges')}
      </Button>
      <Button
        isDisabled={!hasPicks}
        isLoading={state.isLoading}
        onPress={() => state.send('approve')}
      >
        {t('approve')}
      </Button>
    </div>
  );
}

/** The proof that can be reviewed, each with a tick. Proof already approved is marked, and not ticked at first. */
function PickList(props: {
  items: EvidenceResponse[];
  picked: ReadonlySet<string>;
  onChange: (id: string, on: boolean) => void;
}) {
  const t = useTranslations('frameworks.evidence');

  return (
    <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-control border border-line">
      {props.items.map((item) => (
        <li key={item.id} className="p-3">
          <Checkbox
            isSelected={props.picked.has(item.id)}
            onChange={(on) => props.onChange(item.id, on)}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="wrap-anywhere">{item.title}</span>
              {item.status === 'approved' && <Badge color="success">{t('status.approved')}</Badge>}
            </span>
          </Checkbox>
        </li>
      ))}
    </ul>
  );
}
