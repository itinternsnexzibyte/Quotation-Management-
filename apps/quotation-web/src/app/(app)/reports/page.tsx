'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { Alert, Button, Card, DataTable, Input, PageHeader, RequirePermission, Select, StatCard, StatusBadge, Tabs, Toolbar, download, errorMessage, formatDate, formatMoney, formatQty, get, qs, useToast } from '@nexzi/ui';
import { useCustomerOptions } from '@/lib/hooks';
import type { QuotationListItem } from '@/lib/types';

type Tab = 'register' | 'customers' | 'products';

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>('register');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <RequirePermission permission="reports.view">
      <PageHeader title="Reports" description="Reports are built from issued quotation snapshots, so they always match the documents sent to customers." breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Reports' }]} />
      <Tabs
        tabs={[
          { id: 'register', label: 'Quotation register' },
          { id: 'customers', label: 'Customer-wise' },
          { id: 'products', label: 'Product-wise' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-5">
        <Toolbar>
          <label className="flex items-center gap-2 text-sm text-muted">
            From <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" aria-label="From date" />
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            To <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" aria-label="To date" />
          </label>
        </Toolbar>
        {tab === 'register' && <Register from={from} to={to} />}
        {tab === 'customers' && <CustomerWise from={from} to={to} />}
        {tab === 'products' && <ProductWise from={from} to={to} />}
      </div>
    </RequirePermission>
  );
}

function Register({ from, to }: { from: string; to: string }) {
  const toast = useToast();
  const customers = useCustomerOptions();
  const [status, setStatus] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const params = { from: from || undefined, to: to || undefined, status: status || undefined, customerId: customerId || undefined };
  const q = useQuery({ queryKey: ['report-register', params], queryFn: () => get<{ items: QuotationListItem[]; summary: { count: number; issuedTotal: string; byStatus: Record<string, number> }; truncated: boolean }>(`/reports/register${qs(params)}`) });
  const exportAs = async (format: 'xlsx' | 'csv' | 'pdf') => {
    setBusy(format);
    try {
      await download(`/reports/register${qs({ ...params, format })}`, `quotation-register.${format}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
          <option value="">All (excl. drafts)</option>
          <option value="ISSUED">Issued</option>
          <option value="EXPIRED">Expired</option>
          <option value="SUPERSEDED">Superseded</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
        <Select aria-label="Customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-60">
          <option value="">All customers</option>
          {customers.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName}
            </option>
          ))}
        </Select>
        <span className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} loading={busy === 'xlsx'} onClick={() => void exportAs('xlsx')}>
            Excel
          </Button>
          <Button size="sm" variant="secondary" icon={<FileText className="h-4 w-4" />} loading={busy === 'csv'} onClick={() => void exportAs('csv')}>
            CSV
          </Button>
          <Button size="sm" variant="secondary" icon={<FileDown className="h-4 w-4" />} loading={busy === 'pdf'} onClick={() => void exportAs('pdf')}>
            PDF
          </Button>
        </span>
      </div>
      {q.data && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <StatCard label="Quotations" value={q.data.summary.count} />
          <StatCard label="Current issued value" value={`₹${formatMoney(q.data.summary.issuedTotal)}`} />
          <StatCard label="Superseded / cancelled" value={`${q.data.summary.byStatus.SUPERSEDED ?? 0} / ${q.data.summary.byStatus.CANCELLED ?? 0}`} />
        </div>
      )}
      {q.data?.truncated && <Alert tone="warning" className="mb-4">Only the first 5,000 rows are shown. Narrow the date range.</Alert>}
      <Card padded={false}>
        <DataTable
          columns={[
            { key: 'no', header: 'Quotation No.', render: (r) => <span className="font-medium">{r.quotationNumber}</span> },
            { key: 'date', header: 'Date', render: (r) => formatDate(r.quotationDate) },
            { key: 'customer', header: 'Customer', render: (r) => r.customer.companyName },
            { key: 'subject', header: 'Subject', className: 'max-w-[240px] truncate', render: (r) => r.subject },
            { key: 'total', header: 'Grand total', align: 'right', render: (r) => <span className="tabular-nums">₹{formatMoney(r.grandTotal)}</span> },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.expired ? 'EXPIRED' : r.status} /> },
            { key: 'by', header: 'Created by', render: (r) => r.createdBy.name },
          ]}
          rows={q.data?.items}
          rowKey={(r) => r.id}
          loading={q.isLoading}
          error={q.isError ? errorMessage(q.error) : null}
          rowHref={(r) => `/quotations/${r.id}`}
          caption="Quotation register"
          empty={<span>No quotations in this period.</span>}
        />
      </Card>
    </>
  );
}

function CustomerWise({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: ['report-customers', from, to],
    queryFn: () => get<{ id: string; customerCode: string; companyName: string; total: number; issued: number; superseded: number; cancelled: number; issuedValue: string }[]>(`/reports/customers${qs({ from: from || undefined, to: to || undefined })}`),
  });
  return (
    <Card padded={false}>
      <DataTable
        columns={[
          { key: 'c', header: 'Customer', render: (r) => <span><span className="font-medium">{r.companyName}</span> <span className="text-xs text-muted">{r.customerCode}</span></span> },
          { key: 't', header: 'Quotations', align: 'right', render: (r) => r.total },
          { key: 'i', header: 'Issued', align: 'right', render: (r) => r.issued },
          { key: 's', header: 'Superseded', align: 'right', render: (r) => r.superseded },
          { key: 'x', header: 'Cancelled', align: 'right', render: (r) => r.cancelled },
          { key: 'v', header: 'Current issued value', align: 'right', render: (r) => <span className="tabular-nums">₹{formatMoney(r.issuedValue)}</span> },
        ]}
        rows={q.data}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.isError ? errorMessage(q.error) : null}
        rowHref={(r) => `/customers/${r.id}`}
        caption="Customer-wise summary"
        empty={<span>No issued quotations in this period.</span>}
      />
    </Card>
  );
}

function ProductWise({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: ['report-products', from, to],
    queryFn: () => get<{ enabled: boolean; rows: { id: string; productCode: string; name: string; uom: string; packageSize: string; lines: number; quantity: string; taxableValue: string; totalValue: string }[] }>(`/reports/products${qs({ from: from || undefined, to: to || undefined })}`),
  });
  if (q.data && !q.data.enabled) {
    return (
      <Alert title="Product-wise summary is not enabled">
        The specification lists this report as optional, to be provided only if the client requests it. An administrator can enable it in Settings → Reports once confirmed.
      </Alert>
    );
  }
  return (
    <Card padded={false}>
      <DataTable
        columns={[
          { key: 'p', header: 'Product', render: (r) => <span><span className="font-medium">{r.name}</span> <span className="text-xs text-muted">{r.productCode}</span></span> },
          { key: 'l', header: 'Lines', align: 'right', render: (r) => r.lines },
          { key: 'q', header: 'Quantity (packs)', align: 'right', render: (r) => formatQty(r.quantity) },
          { key: 't', header: 'Taxable value', align: 'right', render: (r) => `₹${formatMoney(r.taxableValue)}` },
          { key: 'v', header: 'Total value', align: 'right', render: (r) => `₹${formatMoney(r.totalValue)}` },
        ]}
        rows={q.data?.rows}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.isError ? errorMessage(q.error) : null}
        caption="Product-wise summary"
        empty={<span>No issued quotations in this period.</span>}
      />
    </Card>
  );
}
