'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Copy, Download, FileCheck2, FilePen, Printer, ShieldCheck, Trash2 } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  ErrorState,
  KeyValue,
  PageHeader,
  RequirePermission,
  Skeleton,
  Spinner,
  StatusBadge,
  del,
  download,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  formatQty,
  get,
  openPdf,
  post,
  put,
  useToast,
} from '@nexzi/ui';
import { DocumentFrame } from '@/components/document-frame';
import { useQuotationPermissions } from '@/lib/hooks';
import type { QuotationDetail, QuotationListItem } from '@/lib/types';

export default function QuotationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const perms = useQuotationPermissions();
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'cancel' | 'delete' | 'issue'>(null);

  const q = useQuery({ queryKey: ['quotation', id], queryFn: () => get<QuotationDetail>(`/quotations/${id}`) });
  const doc = useQuery({
    queryKey: ['quotation-doc', id, q.data?.updatedAt],
    enabled: Boolean(q.data),
    queryFn: async () => {
      const res = await fetch(`/api/quotations/${id}/preview`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? 'The document could not be rendered.');
      return res.text();
    },
  });
  const history = useQuery({ queryKey: ['quotation-history', id], enabled: Boolean(q.data && (q.data.revisionNo > 0 || q.data.revisedBy)), queryFn: () => get<QuotationListItem[]>(`/quotations/${id}/history`) });

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['quotation', id] }), qc.invalidateQueries({ queryKey: ['quotations'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const fileName = `${d.quotationNumber ?? 'quotation'}.pdf`;
  const issuedLike = d.status !== 'DRAFT';

  return (
    <RequirePermission permission={['quotations.create', 'quotations.view_all']}>
      <PageHeader
        title={d.quotationNumber ?? 'Draft quotation'}
        description={`${d.customer.companyName} · ${d.subject}`}
        badge={
          <span className="flex gap-2">
            <StatusBadge status={d.expired ? 'EXPIRED' : d.status} />
            {d.revisionNo > 0 && <Badge tone="brand">Revision {d.revisionNo}</Badge>}
          </span>
        }
        breadcrumbs={[{ label: 'Quotations', href: '/quotations' }, { label: d.quotationNumber ?? 'Draft' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {d.status === 'DRAFT' && (
              <>
                <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDialog('delete')} disabled={busy !== null}>
                  Discard
                </Button>
                <ButtonLink variant="secondary" href={`/quotations/${id}/edit`} icon={<FilePen className="h-4 w-4" />}>
                  Edit draft
                </ButtonLink>
                <Button icon={<FileCheck2 className="h-4 w-4" />} onClick={() => setDialog('issue')} loading={busy === 'issue'} disabled={busy !== null}>
                  Generate quotation
                </Button>
              </>
            )}
            {issuedLike && (
              <>
                <Button variant="secondary" icon={<Printer className="h-4 w-4" />} loading={busy === 'print'} disabled={busy !== null} onClick={() => void run('print', () => openPdf(`/quotations/${id}/pdf?inline=true`))}>
                  Print
                </Button>
                <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={busy === 'pdf'} disabled={busy !== null} onClick={() => void run('pdf', async () => { await download(`/quotations/${id}/pdf`, fileName); await refresh(); })}>
                  Download PDF
                </Button>
              </>
            )}
            {d.status === 'ISSUED' && perms.data?.canCancel && (
              <Button variant="ghost" icon={<Ban className="h-4 w-4" />} onClick={() => setDialog('cancel')} disabled={busy !== null}>
                Cancel quotation
              </Button>
            )}
            {d.status === 'ISSUED' && !d.revisedBy && (
              <Button
                icon={<Copy className="h-4 w-4" />}
                loading={busy === 'revise'}
                disabled={busy !== null}
                onClick={() =>
                  void run('revise', async () => {
                    const rev = await post<QuotationDetail>(`/quotations/${id}/revise`);
                    router.push(`/quotations/${rev.id}/edit`);
                  })
                }
              >
                Revise
              </Button>
            )}
            {d.status === 'ISSUED' && d.revisedBy?.status === 'DRAFT' && (
              <ButtonLink href={`/quotations/${d.revisedBy.id}/edit`} icon={<FilePen className="h-4 w-4" />}>
                Continue revision
              </ButtonLink>
            )}
          </div>
        }
      />

      {d.status === 'SUPERSEDED' && d.revisedBy && (
        <Alert tone="info" className="mb-5" title="Superseded">
          Replaced by <Link className="underline" href={`/quotations/${d.revisedBy.id}`}>{d.revisedBy.quotationNumber}</Link>. This document is kept unchanged for the record.
        </Alert>
      )}
      {d.status === 'CANCELLED' && (
        <Alert tone="danger" className="mb-5" title={`Cancelled on ${formatDateTime(d.cancelledAt)}${d.cancelledBy ? ` by ${d.cancelledBy.name}` : ''}`}>
          Reason: {d.cancelReason}
        </Alert>
      )}
      {d.status === 'ISSUED' && !d.hasPdf && (
        <Alert tone="warning" className="mb-5" title="The PDF has not been stored yet">
          The quotation is issued and its values are frozen. Use Download PDF to generate the document from the saved snapshot.
        </Alert>
      )}
      {d.status === 'DRAFT' && <Alert className="mb-5">This draft is priced with today’s approved values. Prices are applied again and frozen when it is issued.</Alert>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Document" padded={false}>
          <div className="p-4">{doc.isLoading ? <Skeleton className="aspect-[210/297] w-full" /> : doc.isError ? <ErrorState message={errorMessage(doc.error)} onRetry={() => void doc.refetch()} /> : <DocumentFrame html={doc.data!} title={`Quotation ${d.quotationNumber ?? 'draft'}`} />}</div>
        </Card>

        <div className="space-y-6">
          <Card title="Summary">
            <dl className="space-y-2 text-sm">
              {[
                ['Subtotal', d.subtotal],
                ['Discount', Number(d.discountTotal) ? `-${d.discountTotal}` : null],
                ['Taxable value', d.taxableTotal],
                ['GST', d.gstTotal],
                ['Freight', Number(d.freightTotal) ? d.freightTotal : null],
                ['Round off', Number(d.roundOff) ? d.roundOff : null],
              ]
                .filter(([, v]) => v !== null)
                .map(([l, v]) => (
                  <div key={l} className="flex justify-between">
                    <dt className="text-muted">{l}</dt>
                    <dd className="tabular-nums">₹{formatMoney(v)}</dd>
                  </div>
                ))}
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <dt className="font-medium">Grand total</dt>
                <dd className="text-xl font-semibold tabular-nums text-primary">₹{formatMoney(d.grandTotal)}</dd>
              </div>
            </dl>
          </Card>

          <Card title="Details">
            <KeyValue
              columns={1}
              items={[
                { label: 'Customer', value: <Link className="text-secondary hover:underline" href={`/customers/${d.customer.id}`}>{d.customer.companyName} ({d.customer.customerCode})</Link> },
                { label: 'Contact', value: d.contact ? `${d.contact.name}${d.contact.designation ? `, ${d.contact.designation}` : ''}` : '—' },
                { label: 'Template', value: `${d.template.name}${d.templateVersion ? ` · v${d.templateVersion.version}${d.templateVersion.clientApproved ? '' : ' (provisional)'}` : ''}` },
                { label: 'Quotation date', value: formatDate(d.quotationDate) },
                { label: 'Valid until', value: d.validUntil ? formatDate(d.validUntil) : '—' },
                { label: 'Delivery terms', value: d.deliveryTerms ?? '—' },
                { label: 'Payment terms', value: d.paymentTerms ?? '—' },
                { label: 'Created by', value: `${d.createdBy?.name ?? '—'} · ${formatDateTime(d.createdAt)}` },
                ...(d.issuedAt ? [{ label: 'Issued', value: `${d.issuedBy?.name ?? '—'} · ${formatDateTime(d.issuedAt)}` }] : []),
              ]}
            />
          </Card>

          <Card title={`Lines (${d.items.length})`}>
            <ul className="divide-y divide-line text-sm">
              {d.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{i.productName}</span>
                    <span className="block text-xs text-muted">
                      {formatQty(i.quantity)} × ₹{formatMoney(i.unitPrice)}
                      {Number(i.discountPercent) ? ` · ${formatQty(i.discountPercent)}% off` : ''} · GST {formatQty(i.gstRate)}%
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">₹{formatMoney(i.lineTotal)}</span>
                </li>
              ))}
              {d.items.length === 0 && <li className="py-2 text-muted">No lines yet.</li>}
            </ul>
          </Card>

          {history.data && history.data.length > 1 && (
            <Card title="Revision history">
              <ol className="relative space-y-3 border-l border-line pl-4 text-sm">
                {history.data.map((h) => (
                  <li key={h.id}>
                    <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${h.id === id ? 'bg-secondary' : 'bg-haze'}`} aria-hidden />
                    <Link href={`/quotations/${h.id}`} className={`font-medium hover:underline ${h.id === id ? 'text-secondary' : 'text-ink'}`}>
                      {h.quotationNumber ?? `Revision ${h.revisionNo} (draft)`}
                    </Link>
                    <span className="ml-2">
                      <StatusBadge status={h.status} />
                    </span>
                    <span className="block text-xs text-muted">
                      {formatDate(h.quotationDate)} · ₹{formatMoney(h.grandTotal)}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {d.pdfSha256 && (
            <Card title="Document integrity">
              <p className="flex items-start gap-2 text-xs text-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                <span>
                  Stored PDF generated {formatDateTime(d.pdfGeneratedAt)}. Every download returns this exact file.
                  <span className="mt-1 block break-all font-mono text-[11px]">SHA-256 {d.pdfSha256}</span>
                </span>
              </p>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'issue'}
        onClose={() => setDialog(null)}
        title="Generate this quotation?"
        message="The server re-applies today’s approved pricing, assigns the quotation number and stores the PDF. It cannot be edited afterwards."
        confirmLabel="Generate quotation"
        loading={busy === 'issue'}
        onConfirm={() =>
          void run('issue', async () => {
            const res = await post<QuotationDetail>(`/quotations/${id}/issue`);
            setDialog(null);
            await refresh();
            if (res.pdfError) toast.error(`Issued as ${res.quotationNumber}; the PDF will be generated on download. (${res.pdfError})`);
            else toast.success(`Quotation ${res.quotationNumber} issued.`);
          })
        }
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        title="Cancel this quotation?"
        message="The quotation stays in the history, marked Cancelled. This cannot be undone."
        tone="danger"
        confirmLabel="Cancel quotation"
        reason={{ label: 'Reason', minLength: 5, placeholder: 'Why is it being cancelled?' }}
        loading={busy === 'cancel'}
        onConfirm={(reason) =>
          void run('cancel', async () => {
            await put(`/quotations/${id}/status`, { status: 'CANCELLED', reason });
            setDialog(null);
            await refresh();
            toast.success('Quotation cancelled.');
          })
        }
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        title="Discard this draft?"
        message="The draft has no number and has not been sent. It will be removed."
        tone="danger"
        confirmLabel="Discard draft"
        loading={busy === 'delete'}
        onConfirm={() =>
          void run('delete', async () => {
            await del(`/quotations/${id}`);
            await refresh();
            toast.success('Draft discarded.');
            router.push('/quotations');
          })
        }
      />
    </RequirePermission>
  );
}
