'use client';

import type { BillingInvoice } from '@neeti-bharat/shared';
import { IconReceipt } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/base/alert/alert';
import { Badge } from '@/components/base/badge/badge';
import { Button } from '@/components/base/button/button';
import { Card } from '@/components/base/card/card';
import { EmptyState } from '@/components/base/empty-state/empty-state';
import { Loading } from '@/components/base/loading/loading';
import {
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
} from '@/components/base/table/table';
import { useGetBillingInvoicesQuery } from '@/lib/api/billing-api';
import { useErrorMessage } from '@/lib/hooks/use-error-message';

const STATUS_COLOR = { paid: 'success', open: 'warning', void: 'gray' } as const;

function InvoiceRow({ invoice }: { invoice: BillingInvoice }) {
  const t = useTranslations('billing.subscription.invoices');
  const format = useFormatter();

  return (
    <TableRow id={invoice.id}>
      <TableCell>{format.dateTime(new Date(invoice.issuedAt), { dateStyle: 'medium' })}</TableCell>
      <TableCell className="tabular-nums">
        {format.number(invoice.amountMinor / 100, {
          style: 'currency',
          currency: invoice.currency,
        })}
      </TableCell>
      <TableCell>
        <Badge color={STATUS_COLOR[invoice.status]}>{t(`status.${invoice.status}`)}</Badge>
      </TableCell>
      <TableCell>
        {invoice.url && (
          <a
            href={invoice.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-brand underline"
          >
            {t('view')}
          </a>
        )}
      </TableCell>
    </TableRow>
  );
}

function Pager({
  page,
  hasMore,
  onPage,
}: {
  page: number;
  hasMore: boolean;
  onPage: (page: number) => void;
}) {
  const t = useTranslations('pagination');
  if (page === 1 && !hasMore) return null;

  return (
    <nav aria-label={t('label')} className="mt-3 flex justify-end gap-2">
      <Button color="secondary" size="sm" isDisabled={page <= 1} onPress={() => onPage(page - 1)}>
        {t('previous')}
      </Button>
      <Button color="secondary" size="sm" isDisabled={!hasMore} onPress={() => onPage(page + 1)}>
        {t('next')}
      </Button>
    </nav>
  );
}

function InvoicesBody() {
  const t = useTranslations('billing.subscription.invoices');
  const errorMessage = useErrorMessage();
  const [page, setPage] = useState(1);
  const { data, error } = useGetBillingInvoicesQuery(page);

  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!data) return <Loading />;
  if (data.items.length === 0) {
    return (
      <Card variant="dashed">
        <EmptyState icon={IconReceipt} title={t('empty.title')} description={t('empty.body')} />
      </Card>
    );
  }

  return (
    <>
      <Table aria-label={t('table')}>
        <TableHeader>
          <TableColumn isRowHeader>{t('date')}</TableColumn>
          <TableColumn>{t('amount')}</TableColumn>
          <TableColumn>{t('statusLabel')}</TableColumn>
          <TableColumn className="w-24">{null}</TableColumn>
        </TableHeader>
        <TableBody>
          {data.items.map((invoice) => (
            <InvoiceRow key={invoice.id} invoice={invoice} />
          ))}
        </TableBody>
      </Table>
      <Pager page={data.page} hasMore={data.hasMore} onPage={setPage} />
    </>
  );
}

/** The charges made on the subscription, newest first. The table is its own surface, so it is not put in a card. Admins only: the API refuses everyone else. */
export function InvoicesCard() {
  const t = useTranslations('billing.subscription.invoices');

  return (
    <section aria-labelledby="invoices-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="invoices-heading" className="text-title font-medium text-fg">
          {t('title')}
        </h2>
        <p className="mt-1 text-body text-fg-muted">{t('description')}</p>
      </div>
      <InvoicesBody />
    </section>
  );
}
