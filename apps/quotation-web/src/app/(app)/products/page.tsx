'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PackagePlus } from 'lucide-react';
import { Badge, Button, DataTable, PageHeader, Pagination, RequirePermission, SearchInput, Select, StatusBadge, Toolbar, errorMessage, formatDate, formatMoney, formatQty, get, qs, useAuth, useListParams, type Column, type Page } from '@nexzi/ui';
import { ProductDialog } from '@/components/product-dialog';
import type { Product } from '@/lib/types';

export default function ProductsPage() {
  const lp = useListParams({ sortBy: 'name', sortDir: 'asc', filters: { status: '', uom: '' } });
  const { can } = useAuth();
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (sp.get('new') === '1' && can('products.manage')) setAdding(true);
  }, [sp, can]);
  const q = useQuery({ queryKey: ['products', lp.query], queryFn: () => get<Page<Product>>(`/products${qs(lp.query)}`), placeholderData: (p) => p });
  const showPrice = can('pricing.view');
  const columns: Column<Product>[] = [
    { key: 'productCode', header: 'Code', sortable: true, render: (p) => <span className="font-mono text-xs">{p.productCode}</span> },
    { key: 'name', header: 'Product', sortable: true, render: (p) => <span className="font-medium text-ink">{p.name}</span> },
    { key: 'pack', header: 'Package', render: (p) => `${formatQty(p.packageSize)} ${p.uom === 'LITRE' ? 'L' : 'kg'}` },
    { key: 'moq', header: 'MOQ', align: 'right', render: (p) => formatQty(p.moq) },
    ...(showPrice
      ? [
          {
            key: 'price',
            header: 'Current unit price',
            align: 'right' as const,
            render: (p: Product) => (p.currentPrice ? <span className="tabular-nums">₹{formatMoney(p.currentPrice.unitPrice)}</span> : <Badge tone="warning">No price</Badge>),
          },
          { key: 'since', header: 'Effective from', render: (p: Product) => (p.currentPrice ? formatDate(p.currentPrice.effectiveFrom) : '—') },
        ]
      : []),
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
  ];
  return (
    <RequirePermission permission="products.view">
      <PageHeader
        title="Products"
        description="Product master: approved descriptions, package sizes, units and minimum order quantities."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Products' }]}
        actions={can('products.manage') ? <Button icon={<PackagePlus className="h-4 w-4" />} onClick={() => setAdding(true)}>Add product</Button> : undefined}
      />
      <Toolbar>
        <SearchInput value={lp.search} onChange={lp.setSearch} placeholder="Name or product code…" className="w-full sm:w-80" />
        <Select aria-label="Status" value={lp.filters.status} onChange={(e) => lp.setFilter('status', e.target.value)} className="w-full sm:w-40">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </Select>
        <Select aria-label="Unit" value={lp.filters.uom} onChange={(e) => lp.setFilter('uom', e.target.value)} className="w-full sm:w-36">
          <option value="">All units</option>
          <option value="LITRE">Litre</option>
          <option value="KG">Kilogram</option>
        </Select>
      </Toolbar>
      <DataTable
        columns={columns}
        rows={q.data?.items}
        rowKey={(p) => p.id}
        loading={q.isLoading}
        error={q.isError ? errorMessage(q.error) : null}
        onRetry={() => void q.refetch()}
        sortBy={lp.sortBy}
        sortDir={lp.sortDir}
        onSort={lp.toggleSort}
        rowHref={(p) => `/products/${p.id}`}
        caption="Products"
        empty={<span>No products match these filters.</span>}
      />
      {q.data && <Pagination page={q.data.page} totalPages={q.data.totalPages} total={q.data.total} pageSize={q.data.pageSize} onPage={lp.setPage} onPageSize={lp.setPageSize} />}
      {adding && (
        <ProductDialog
          product={null}
          onClose={() => setAdding(false)}
          onSaved={(p) => {
            void qc.invalidateQueries({ queryKey: ['products'] });
            setAdding(false);
            router.push(`/products/${p.id}`);
          }}
        />
      )}
    </RequirePermission>
  );
}
