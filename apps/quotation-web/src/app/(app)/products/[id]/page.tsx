'use client';
import { use, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, DataTable, ErrorState, KeyValue, PageHeader, RequirePermission, Spinner, StatusBadge, errorMessage, formatDate, formatDateTime, formatMoney, formatQty, get, post, useAuth, useToast } from '@nexzi/ui';
import { PriceVersionDialog } from '@/components/price-version-dialog';
import { ProductDialog } from '@/components/product-dialog';
import type { PriceVersion, Product } from '@/lib/types';

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [retire, setRetire] = useState<PriceVersion | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['product', id], queryFn: () => get<Product>(`/products/${id}`) });
  const history = useQuery({ queryKey: ['price-history', id], enabled: can('pricing.view'), queryFn: () => get<PriceVersion[]>(`/products/${id}/price-history`) });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['product', id] }), qc.invalidateQueries({ queryKey: ['price-history', id] }), qc.invalidateQueries({ queryKey: ['products'] }), qc.invalidateQueries({ queryKey: ['catalog'] })]);

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const p = q.data;

  return (
    <RequirePermission permission="products.view">
      <PageHeader
        title={p.name}
        description={p.productCode}
        badge={<StatusBadge status={p.status} />}
        breadcrumbs={[{ label: 'Products', href: '/products' }, { label: p.productCode }]}
        actions={
          <div className="flex gap-2">
            {can('products.manage') && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit product
              </Button>
            )}
            {can('pricing.manage') && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setPricing(true)}>
                New price version
              </Button>
            )}
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <Card title="Product master">
          <KeyValue
            columns={1}
            items={[
              { label: 'Product code', value: <span className="font-mono">{p.productCode}</span> },
              { label: 'Description', value: <span className="whitespace-pre-line">{p.description}</span> },
              { label: 'Package size', value: `${formatQty(p.packageSize)} ${p.uom === 'LITRE' ? 'litres' : 'kg'}` },
              { label: 'Minimum order quantity', value: formatQty(p.moq) },
              ...(p.issuedQuotationLines !== undefined ? [{ label: 'Lines on issued quotations', value: String(p.issuedQuotationLines) }] : []),
              { label: 'Last updated', value: formatDateTime(p.updatedAt) },
            ]}
          />
        </Card>
        {can('pricing.view') ? (
          <Card title="Price history" padded={false}>
            <DataTable
              columns={[
                { key: 'v', header: 'Version', render: (r) => <span className="font-medium">v{r.version}</span> },
                { key: 'list', header: 'List price', align: 'right', render: (r) => `₹${formatMoney(r.listPrice)}` },
                { key: 'unit', header: 'Unit price', align: 'right', render: (r) => `₹${formatMoney(r.unitPrice)}` },
                { key: 'disc', header: 'Discount', align: 'right', render: (r) => `${formatQty(r.discountPercent)}%` },
                { key: 'from', header: 'Effective', render: (r) => `${formatDate(r.effectiveFrom)} → ${r.effectiveTo ? formatDate(r.effectiveTo) : 'open'}` },
                { key: 'state', header: 'State', render: (r) => <Badge tone={r.state === 'CURRENT' ? 'success' : r.state === 'SCHEDULED' ? 'info' : r.state === 'RETIRED' ? 'danger' : 'neutral'}>{r.state.toLowerCase()}</Badge> },
                { key: 'by', header: 'Added by', render: (r) => <span className="text-xs text-muted">{r.createdByName ?? '—'} · {formatDate(r.createdAt)}{r.note ? ` · ${r.note}` : ''}</span> },
                {
                  key: 'act',
                  header: <span className="sr-only">Actions</span>,
                  render: (r) =>
                    can('pricing.manage') && (r.state === 'SCHEDULED' || r.state === 'CURRENT') ? (
                      <Button size="sm" variant="ghost" onClick={() => setRetire(r)}>
                        Retire
                      </Button>
                    ) : null,
                },
              ]}
              rows={history.data}
              rowKey={(r) => r.id}
              loading={history.isLoading}
              error={history.isError ? errorMessage(history.error) : null}
              caption="Price versions"
              empty={<span>No price recorded yet. Quotations cannot include this product until a price is added.</span>}
            />
          </Card>
        ) : (
          <Card title="Pricing">
            <p className="text-sm text-muted">Approved pricing is applied automatically on quotations. Price history is visible to administrators only.</p>
          </Card>
        )}
      </div>
      {editing && (
        <ProductDialog
          product={p}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void refresh();
          }}
        />
      )}
      {pricing && (
        <PriceVersionDialog
          product={p}
          current={p.currentPrice}
          onClose={() => setPricing(false)}
          onSaved={() => {
            setPricing(false);
            void refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={retire !== null}
        onClose={() => setRetire(null)}
        title={`Retire price version v${retire?.version}?`}
        message="A retired version is no longer used for new quotations. Quotations already issued keep their prices."
        tone="danger"
        confirmLabel="Retire version"
        reason={{ label: 'Reason', minLength: 5 }}
        loading={busy}
        onConfirm={async (reason) => {
          setBusy(true);
          try {
            await post(`/products/${id}/prices/${retire!.id}/retire`, { reason });
            toast.success('Price version retired.');
            setRetire(null);
            await refresh();
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </RequirePermission>
  );
}
