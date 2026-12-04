'use client';

import { IconDownload, IconFile, IconLink, IconNote, IconTrash } from '@tabler/icons-react';
import type { EvidenceResponse } from '@neeti-bharat/shared';
import { useFormatter, useTranslations } from 'next-intl';
import { Alert } from '@/components/base/alert/alert';
import { Badge } from '@/components/base/badge/badge';
import { Button } from '@/components/base/button/button';
import { ConfirmDialog } from '@/components/base/confirm-dialog/confirm-dialog';
import { Tooltip } from '@/components/base/tooltip/tooltip';
import { useCan } from '@/components/providers/user-provider';
import { ApprovalButton } from './evidence-approval';
import {
  useDownloadEvidenceMutation,
  useRemoveEvidenceMutation,
  useSetEvidenceStatusMutation,
} from '@/lib/api/evidence-api';
import { formatFileSize } from '@/lib/file-size';
import { useErrorMessage } from '@/lib/hooks/use-error-message';
import { fileExtension } from '@/lib/proof-file';
import { cx } from '@/lib/utils/cx';

const KIND_ICONS = { link: IconLink, note: IconNote, file: IconFile } as const;

/** One piece of proof: what it is, who added it and when, and for those who can edit, ways to change or remove it. */
export function EvidenceRow(props: { controlId: string; item: EvidenceResponse }) {
  const { controlId, item } = props;
  const { canEdit, canApprove } = useCan();
  const KindIcon = KIND_ICONS[item.kind];
  const download = useDownload(controlId, item);

  return (
    <li
      className={cx(
        'flex flex-wrap items-start gap-x-3 gap-y-2 p-3',
        item.status === 'draft' && 'bg-brand-soft/40',
      )}
    >
      <KindIcon className="mt-0.5 size-4 shrink-0 text-fg-subtle" />
      <RowText item={item} error={download.error} />
      <div className="flex shrink-0 items-center gap-1">
        {canApprove && <ApprovalButton controlId={controlId} item={item} />}
        {canEdit && item.status !== 'approved' && <ToggleDraft controlId={controlId} item={item} />}
        {item.kind === 'file' && <DownloadButton download={download} />}
        {canEdit && <RemoveEvidence controlId={controlId} item={item} />}
      </div>
    </li>
  );
}

/** The title, then one quiet line: draft or not, what the file is, and who added it and when. */
function RowText({
  item,
  error,
}: {
  item: EvidenceResponse;
  error: ReturnType<typeof useDownload>['error'];
}) {
  const errorMessage = useErrorMessage();

  return (
    <div className="min-w-0 flex-1 basis-64">
      <p className="text-body font-medium wrap-anywhere text-fg">{item.title}</p>
      {item.url && <ExternalLink url={item.url} />}
      {item.note && (
        <p className="mt-0.5 text-label whitespace-pre-wrap text-fg-muted">{item.note}</p>
      )}
      <MetaLine item={item} />
      <ReviewNote item={item} />
      {error ? (
        <div className="mt-2">
          <Alert tone="error">{errorMessage(error)}</Alert>
        </div>
      ) : null}
    </div>
  );
}

/** Draft or approved, what the file is, who added it and when, and who approved it and when. */
function MetaLine({ item }: { item: EvidenceResponse }) {
  const t = useTranslations('frameworks.evidence');
  const format = useFormatter();
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-fg-subtle">
      {item.status === 'draft' && <Badge color="brand">{t('status.draft')}</Badge>}
      {item.kind === 'file' && <span>{fileMeta(item, t)}</span>}
      <span>{t('addedBy', { name: item.addedByName, date: day(item.createdAt) })}</span>
      {item.approvedAt && (
        <span className="text-success">
          {t('approvedBy', { name: item.approvedByName ?? '', date: day(item.approvedAt) })}
        </span>
      )}
    </div>
  );
}

/** What the reviewer wrote: what to change on a draft that was sent back, or a comment on approved proof. */
function ReviewNote({ item }: { item: EvidenceResponse }) {
  const t = useTranslations('frameworks.evidence');
  const format = useFormatter();
  if (!item.reviewNote || !item.reviewedAt) return null;
  const when = {
    name: item.reviewedByName ?? '',
    date: format.dateTime(new Date(item.reviewedAt), { dateStyle: 'medium' }),
  };

  return (
    <div className="mt-2 rounded-control border border-line bg-surface p-2.5">
      <p className="text-caption font-semibold text-fg-muted">
        {t(item.status === 'draft' ? 'changesRequestedBy' : 'reviewCommentBy', when)}
      </p>
      <p className="mt-0.5 text-label whitespace-pre-wrap text-fg">{item.reviewNote}</p>
    </div>
  );
}

/** "DOCX · 27 KB". The file's name is added only when it is not already the title. */
function fileMeta(
  item: EvidenceResponse,
  t: (key: 'fileKind' | 'fileMeta', values: Record<string, string>) => string,
): string {
  const size = formatFileSize(item.fileSize ?? 0);
  const name = item.fileName ?? '';
  if (name === item.title) return t('fileKind', { type: fileExtension(name), size });
  return t('fileMeta', { name, size });
}

/** Marks a draft as final, or final proof as a draft again. Only final proof counts. */
function ToggleDraft({ controlId, item }: { controlId: string; item: EvidenceResponse }) {
  const t = useTranslations('frameworks.evidence');
  const [setStatus, { isLoading }] = useSetEvidenceStatusMutation();
  const isDraft = item.status === 'draft';

  return (
    <Button
      color={isDraft ? 'secondary' : 'tertiary'}
      size="sm"
      isLoading={isLoading}
      onPress={() =>
        setStatus({ controlId, evidenceId: item.id, status: isDraft ? 'final' : 'draft' })
      }
    >
      {t(isDraft ? 'markFinal' : 'markDraft')}
    </Button>
  );
}

/** The bin on a piece of proof. Asks first, because the control may stop counting as done. */
function RemoveEvidence({ controlId, item }: { controlId: string; item: EvidenceResponse }) {
  const t = useTranslations('frameworks.evidence');
  const [remove] = useRemoveEvidenceMutation();

  return (
    <ConfirmDialog
      trigger={
        <Tooltip label={t('remove')}>
          <Button
            color="tertiary"
            size="sm"
            isIconOnly
            iconLeading={IconTrash}
            aria-label={t('remove')}
          />
        </Tooltip>
      }
      title={t('removeTitle', { title: item.title })}
      description={t('removeBody')}
      confirmLabel={t('removeConfirm')}
      onConfirm={() => remove({ controlId, evidenceId: item.id })}
    />
  );
}

/** A link opens in a new tab, and gives the page no handle back to this one. */
function ExternalLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="block truncate text-label text-brand underline-offset-2 hover:underline"
    >
      {url}
    </a>
  );
}

/** Fetches a short-lived link to the file and saves it. */
function useDownload(controlId: string, item: EvidenceResponse) {
  const [fetchLink, { isLoading, error }] = useDownloadEvidenceMutation();

  async function run() {
    const result = await fetchLink({ controlId, evidenceId: item.id });
    // The file arrives as an attachment, so the page stays where it is. A new tab would be blocked after the wait.
    if (result.data) window.location.assign(result.data.url);
  }

  return { run, isLoading, error };
}

/** The download icon, between the other actions on the right of the row. */
function DownloadButton({ download }: { download: ReturnType<typeof useDownload> }) {
  const t = useTranslations('frameworks.evidence');

  return (
    <Tooltip label={t('download')}>
      <Button
        color="tertiary"
        size="sm"
        isIconOnly
        iconLeading={IconDownload}
        aria-label={t('download')}
        isLoading={download.isLoading}
        onPress={download.run}
      />
    </Tooltip>
  );
}
