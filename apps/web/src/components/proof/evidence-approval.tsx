'use client';

import { IconArrowBackUp } from '@tabler/icons-react';
import type { EvidenceResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/base/button/button';
import { Tooltip } from '@/components/base/tooltip/tooltip';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { useSetEvidenceApprovalMutation } from '@/lib/api/evidence-api';

/**
 * Approves final proof, or takes an approval back. It asks first, because it puts a name and a date on the proof.
 * Only final or approved proof has one: a draft has to be marked final by its author before it can be approved.
 */
export function ApprovalButton({ controlId, item }: { controlId: string; item: EvidenceResponse }) {
  const t = useTranslations('frameworks.evidence');
  const [setApproval] = useSetEvidenceApprovalMutation();
  if (item.status === 'draft') return null;
  const approving = item.status === 'final';
  const key = approving ? 'approve' : 'takeBack';

  return (
    <ConfirmDialog
      tone={approving ? 'primary' : 'danger'}
      trigger={
        approving ? (
          <Button color="secondary" size="sm">
            {t(key)}
          </Button>
        ) : (
          <Tooltip label={t(key)}>
            <Button
              color="tertiary"
              size="sm"
              isIconOnly
              iconLeading={IconArrowBackUp}
              aria-label={t(key)}
            />
          </Tooltip>
        )
      }
      title={t(`${key}Title`, { title: item.title })}
      description={t(`${key}Body`)}
      confirmLabel={t(`${key}Confirm`)}
      onConfirm={() => setApproval({ controlId, evidenceId: item.id, approved: approving })}
    />
  );
}
