'use client';

import { IconCircle, IconCircleCheck } from '@tabler/icons-react';
import { useState } from 'react';
import type { ControlResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/base/badge/badge';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { Modal } from '@/components/base/modal/modal';
import { ControlStatusBadge } from '@/components/frameworks/control-status-badge';
import { PolicyChoices } from '@/components/frameworks/control-form';
import { useCan } from '@/components/providers/user-provider';
import { Link } from '@/i18n/navigation';
import { useSaveControlMutation } from '@/lib/api/control-edit-api';
import { cx } from '@/lib/utils/cx';

/** One line of the summary: a tick when that part is complete, an open circle when it is not. */
function StandRow({ ok, children }: { ok: boolean; children: string }) {
  const Icon = ok ? IconCircleCheck : IconCircle;

  return (
    <li className={cx('flex items-center gap-2 text-body', ok ? 'text-fg' : 'text-accent')}>
      <Icon className="size-4 shrink-0" />
      {children}
    </li>
  );
}

/** The control's status, with its policies and its proof counted separately so each number can be checked. */
export function ControlProgress({ control }: { control: ControlResponse }) {
  const t = useTranslations('proofPage.control');
  const policiesOk =
    control.policiesTotal > 0 && control.policiesApproved === control.policiesTotal;
  const proofOk = control.proofRequired > 0 && control.proofProvided >= control.proofRequired;

  return (
    <Card title={t('standsTitle')} actions={<ControlStatusBadge status={control.status} />}>
      <ul className="flex flex-col gap-2">
        <StandRow ok={policiesOk}>
          {control.policiesTotal === 0
            ? t('stands.noPolicies')
            : t('stands.policies', {
                approved: control.policiesApproved,
                total: control.policiesTotal,
              })}
        </StandRow>
        <StandRow ok={proofOk}>
          {control.proofRequired === 0
            ? t('stands.noProof')
            : t('stands.proof', {
                provided: control.proofProvided,
                required: control.proofRequired,
              })}
        </StandRow>
      </ul>
    </Card>
  );
}

/** Only the policy list is changed here. The rest of the control is kept exactly as it is. */
function ChangePolicies({ control }: { control: ControlResponse }) {
  const t = useTranslations('proofPage.control.policies');
  const [save, { isLoading }] = useSaveControlMutation();

  return (
    <Modal
      trigger={
        <Button color="secondary" size="sm">
          {t('change')}
        </Button>
      }
      title={t('changeTitle')}
    >
      {(close) => (
        <PolicyPicker control={control} isSaving={isLoading} onDone={close} save={save} />
      )}
    </Modal>
  );
}

function PolicyPicker(props: {
  control: ControlResponse;
  isSaving: boolean;
  onDone: () => void;
  save: ReturnType<typeof useSaveControlMutation>[0];
}) {
  const { control } = props;
  const t = useTranslations('proofPage.control.policies');
  const [ids, setIds] = useState(() => control.policies.map((policy) => policy.id));

  async function submit() {
    const result = await props.save({
      id: control.id,
      title: control.title,
      description: control.description,
      assigneeId: control.assignee?.id ?? null,
      reviewDate: control.reviewDate,
      policyIds: ids,
      ownerRole: control.ownerRole,
    });
    if (!('error' in result)) props.onDone();
  }

  return (
    <div className="flex flex-col gap-4">
      <PolicyChoices selected={ids} onChange={setIds} />
      <div className="flex justify-end gap-2">
        <Button color="tertiary" onPress={props.onDone}>
          {t('cancel')}
        </Button>
        <Button isLoading={props.isSaving} onPress={submit}>
          {t('save')}
        </Button>
      </div>
    </div>
  );
}

/** The policies that cover the control, each with where it stands. */
export function ControlPolicies({ control }: { control: ControlResponse }) {
  const t = useTranslations('proofPage.control.policies');
  const tStatus = useTranslations('policies.status');
  const { canEdit } = useCan();

  return (
    <Card
      title={t('title')}
      description={t('description')}
      actions={canEdit ? <ChangePolicies control={control} /> : undefined}
    >
      {control.policies.length === 0 ? (
        <p className="text-body text-fg-muted">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {control.policies.map((policy) => (
            <li
              key={policy.id}
              className="flex flex-col gap-1.5 rounded-control border border-line p-3"
            >
              <Link
                href={`/policies/${policy.id}`}
                className="text-body font-medium text-fg underline-offset-2 hover:text-brand hover:underline"
              >
                {policy.title}
              </Link>
              <div>
                <Badge color={policy.status === 'approved' ? 'success' : 'warning'}>
                  {tStatus(policy.status)}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
