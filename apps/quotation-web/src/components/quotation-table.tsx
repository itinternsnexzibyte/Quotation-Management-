'use client';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, Eye, FilePen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge, DataTable, Input, Pagination, SearchInput, Select, StatusBadge, Toolbar, download, errorMessage, formatDate, formatMoney, get, post, qs, useAuth, useListParams, useToast, type Column, type Page } from '@nexzi/ui';
import { useCatalog, useCustomerOptions } from '@/lib/hooks';
import type { QuotationListItem } from '@/lib/types';

const FILTERS = { status: '', customerId: '', templateId: '', productId: '', from: '', to: '' };

/** The quotation register used by both the working list and the history view. */
export function QuotationTable({ mode }: { mode: 'working' | 'history' }) {
  const lp = useListParams({ sortBy: mode === 'history' ? 'quotationDate' : 'updatedAt', sortDir: 'desc', filters: FILTERS });
  const { can } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const customers = useCustomerOptions();
  const catalog = useCatalog(undefined);
  const q = useQuery({ queryKey: ['quotations', lp.query], queryFn: () => get<Page<QuotationListItem>>(`/quotations${qs(lp.query)}`), placeholderData: (p) => p });

  const revise = async (row: QuotationListItem) => {
    setBusy(row.id);
    try {
      const rev = await post<{ id: string }>(`/quotations/${row.id}/revise`);
      router.push(`/quotations/${rev.id}/edit`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const pdf = async (row: QuotationListItem) => {
    setBusy(row.id);
    try {
      await download(`/quotations/${row.id}/pdf`, `${row.quotationNumber}.pdf`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const columns: Column<QuotationListItem>[] = [
    {
      key: 'quotationNumber',
      header: 'Quotation No.',
      sortable: true,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className="font-medium text-ink">{r.quotationNumber ?? <span className="text-muted">Not issued</span>}</span>
          {r.isRevision && <Badge tone="brand">Rev {r.revisionNo}</Badge>}
        </span>
      ),
    },
    { key: 'quotationDate', header: 'Date', sortable: true, render: (r) => formatDate(r.quotationDate) },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => (
        <span>
          <span className="block text-ink">{r.customer.companyName}</span>
          <span className="block text-xs text-muted">{r.customer.customerCode}</span>
        </span>
      ),
    },
    { key: 'subject', header: 'Subject', className: 'max-w-[260px] truncate', render: (r) => <span title={r.subject}>{r.subject}</span> },
    { key: 'template', header: 'Template', render: (r) => r.template.name },
    { key: 'grandTotal', header: 'Grand total', align: 'right', sortable: true, render: (r) => <span className="font-medium tabular-nums">₹{formatMoney(r.grandTotal)}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.expired ? 'EXPIRED' : r.status} /> },
    { key: 'createdBy', header: 'Created by', render: (r) => r.createdBy.name },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (r) => (
        <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <IconBtn label="View" onClick={() => router.push(`/quotations/${r.id}`)} icon={<Eye className="h-4 w-4" />} />
          {r.status === 'DRAFT' && can('quotations.create') && <IconBtn label="Edit draft" onClick={() => router.push(`/quotations/${r.id}/edit`)} icon={<FilePen className="h-4 w-4" />} />}
          {r.status !== 'DRAFT' && <IconBtn label="Download PDF" disabled={busy === r.id} onClick={() => void pdf(r)} icon={<Download className="h-4 w-4" />} />}
          {r.status === 'ISSUED' && can('quotations.create') && <IconBtn label="Revise" disabled={busy === r.id} onClick={() => void revise(r)} icon={<Copy className="h-4 w-4" />} />}
        </span>
      ),
    },
  ];

  const exportAs = async (format: 'xlsx' | 'csv' | 'pdf') => {
    try {
      await download(`/reports/register${qs({ ...lp.filters, search: lp.search, format, includeDrafts: lp.filters.status === 'DRAFT' ? 'true' : 'false' })}`, `quotation-register.${format}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div>
      {mode === 'working' && (
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Status">
          {[
            ['', 'All'],
            ['DRAFT', 'Drafts'],
            ['ISSUED', 'Issued'],
            ['EXPIRED', 'Expired'],
            ['SUPERSEDED', 'Superseded'],
            ['CANCELLED', 'Cancelled'],
          ].map(([v, l]) => (
            <button
              key={v}
              role="tab"
              aria-selected={lp.filters.status === v}
              onClick={() => lp.setFilter('status', v)}
              className={`fx-btn rounded-full border px-3 py-1.5 text-sm ${lp.filters.status === v ? 'border-secondary bg-secondary text-white' : 'border-line bg-white text-muted hover:border-haze hover:text-ink'}`}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      <Toolbar>
        <SearchInput value={lp.search} onChange={lp.setSearch} placeholder="Number, customer, subject or product…" className="w-full sm:w-72" />
        <Select aria-label="Customer" value={lp.filters.customerId} onChange={(e) => lp.setFilter('customerId', e.target.value)} className="w-full sm:w-56">
          <option value="">All customers</option>
          {customers.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName}
            </option>
          ))}
        </Select>
        <Select aria-label="Template" value={lp.filters.templateId} onChange={(e) => lp.setFilter('templateId', e.target.value)} className="w-full sm:w-40">
          <option value="">All templates</option>
          {catalog.data?.templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        {mode === 'history' && (
          <>
            <Select aria-label="Status" value={lp.filters.status} onChange={(e) => lp.setFilter('status', e.target.value)} className="w-full sm:w-40">
              <option value="">All statuses</option>
              <option value="ISSUED">Issued</option>
              <option value="EXPIRED">Expired</option>
              <option value="SUPERSEDED">Superseded</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="DRAFT">Draft</option>
            </Select>
            <Select aria-label="Product" value={lp.filters.productId} onChange={(e) => lp.setFilter('productId', e.target.value)} className="w-full sm:w-48">
              <option value="">All products</option>
              {catalog.data?.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </>
        )}
        <label className="flex items-center gap-1 text-xs text-muted">
          From
          <Input type="date" aria-label="From date" value={lp.filters.from} onChange={(e) => lp.setFilter('from', e.target.value)} className="h-9 w-36" />
        </label>
        <label className="flex items-center gap-1 text-xs text-muted">
          To
          <Input type="date" aria-label="To date" value={lp.filters.to} onChange={(e) => lp.setFilter('to', e.target.value)} className="h-9 w-36" />
        </label>
        {mode === 'history' && can('reports.view') && (
          <span className="ml-auto flex gap-1">
            {(['xlsx', 'csv', 'pdf'] as const).map((f) => (
              <button key={f} onClick={() => void exportAs(f)} className="fx-btn h-9 rounded-lg border border-line bg-white px-3 text-xs font-medium uppercase text-muted hover:border-haze hover:text-ink">
                {f}
              </button>
            ))}
          </span>
        )}
      </Toolbar>
      <DataTable
        columns={columns}
        rows={q.data?.items}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.isError ? errorMessage(q.error) : null}
        onRetry={() => void q.refetch()}
        sortBy={lp.sortBy}
        sortDir={lp.sortDir}
        onSort={lp.toggleSort}
        rowHref={(r) => `/quotations/${r.id}`}
        caption={mode === 'history' ? 'Quotation history' : 'Quotations'}
        empty={<span>No quotations match these filters.</span>}
      />
      {q.data && <Pagination page={q.data.page} totalPages={q.data.totalPages} total={q.data.total} pageSize={q.data.pageSize} onPage={lp.setPage} onPageSize={lp.setPageSize} />}
    </div>
  );
}

function IconBtn({ label, icon, onClick, disabled }: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="fx-btn flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-mist hover:text-primary disabled:opacity-40">
      {icon}
    </button>
  );
}
