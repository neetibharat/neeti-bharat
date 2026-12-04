'use client';

import type { ArchivedRuleResponse } from '@neeti-bharat/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { useRestoreRuleMutation } from '@/lib/api/framework-edit-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

interface RuleRowProps {
  rule: ArchivedRuleResponse;
  busy: boolean;
  onRestore: (withControls: boolean) => void;
}

function RuleRow({ rule, busy, onRestore }: RuleRowProps) {
  const t = useTranslations('frameworks.archivedRules');

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <span className="flex flex-col">
        <span className="text-body text-fg">{`${rule.reference} · ${rule.title}`}</span>
        <span className="text-caption text-fg-muted">
          {t('controls', { count: rule.controls.length })}
        </span>
      </span>
      <span className="flex gap-2">
        {rule.controls.length > 0 && (
          <Button size="sm" isDisabled={busy} onPress={() => onRestore(true)}>
            {t('restoreWithControls')}
          </Button>
        )}
        <Button color="secondary" size="sm" isDisabled={busy} onPress={() => onRestore(false)}>
          {t('restoreRule')}
        </Button>
      </span>
    </li>
  );
}

/** Rules that have been archived. They leave the list until restored, with or without the controls under them. */
export function ArchivedRules({ rules }: { rules: ArchivedRuleResponse[] }) {
  const t = useTranslations('frameworks.archivedRules');
  const errorMessage = useErrorMessage();
  const [restore, { isLoading, error }] = useRestoreRuleMutation();

  return (
    <Card title={t('title')} description={t('description')}>
      <ul className="divide-y divide-line">
        {rules.map((rule) => (
          <RuleRow
            key={rule.id}
            rule={rule}
            busy={isLoading}
            onRestore={(withControls) => void restore({ id: rule.id, withControls })}
          />
        ))}
      </ul>
      {error ? (
        <Alert tone="error" className="mt-3">
          {errorMessage(error)}
        </Alert>
      ) : null}
    </Card>
  );
}
