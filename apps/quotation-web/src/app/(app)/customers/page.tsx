'use client';
import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Badge, ButtonLink, DataTable, PageHeader, Pagination, RequirePermission, SearchInput, Select, StatusBadge, Toolbar, errorMessage, get, qs, useAuth, useListParams, type Column, type Page } from '@nexzi/ui';
import type { Customer } from '@/lib/types';

export default function CustomersPage() {
  const lp = useListParams({ sortBy: 'companyName', sortDir: 'asc', filters: { status: '', hasGstin: '' } });
  const { can } = useAuth();
  const q = useQuery({ queryKey: ['customers', lp.query], queryFn: () => get<Page<Customer>>(`/customers${qs(lp.query)}`), placeholderData: (p) => p });
  const columns: Column<Customer>[] = [
    { key: 'customerCode', header: 'Customer ID', sortable: true, render: (c) => <span className="font-mono text-xs">{c.customerCode}</span> },
    { key: 'companyName', header: 'Company', sortable: true, render: (c) => <span className="font-medium text-ink">{c.companyName}</span> },
    { key: 'location', header: 'Location', render: (c) => [c.city, c.state].filter(Boolean).join(', ') || '—' },
    { key: 'gstin', header: 'GSTIN', render: (c) => (c.gstin ? <span className="font-mono text-xs">{c.gstin}</span> : <Badge tone="warning">Missing</Badge>) },
    { key: 'contact', header: 'Primary contact', render: (c) => c.primaryContact ?? '—' },
    { key: 'quotations', header: 'Quotations', align: 'right', render: (c) => c.quotationCount ?? 0 },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  ];
  return (
    <RequirePermission permission="customers.view">
      <PageHeader
        title="Customers"
        description="Customer master: addresses, GST details, contact persons and default terms."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Customers' }]}
        actions={can('customers.manage') ? <ButtonLink href="/customers/new" icon={<UserPlus className="h-4 w-4" />}>Add customer</ButtonLink> : undefined}
      />
      <Toolbar>
        <SearchInput value={lp.search} onChange={lp.setSearch} placeholder="Name, customer ID, GSTIN or city…" className="w-full sm:w-80" />
        <Select aria-label="Status" value={lp.filters.status} onChange={(e) => lp.setFilter('status', e.target.value)} className="w-full sm:w-40">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </Select>
        <Select aria-label="GSTIN" value={lp.filters.hasGstin} onChange={(e) => lp.setFilter('hasGstin', e.target.value)} className="w-full sm:w-44">
          <option value="">Any GSTIN</option>
          <option value="true">With GSTIN</option>
          <option value="false">Without GSTIN</option>
        </Select>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={q.data?.items}
        rowKey={(c) => c.id}
        loading={q.isLoading}
        error={q.isError ? errorMessage(q.error) : null}
        onRetry={() => void q.refetch()}
        sortBy={lp.sortBy}
        sortDir={lp.sortDir}
        onSort={lp.toggleSort}
        rowHref={(c) => `/customers/${c.id}`}
        caption="Customers"
        empty={<span>No customers match these filters.</span>}
      />
      {q.data && <Pagination page={q.data.page} totalPages={q.data.totalPages} total={q.data.total} pageSize={q.data.pageSize} onPage={lp.setPage} onPageSize={lp.setPageSize} />}
    </RequirePermission>
  );
}
