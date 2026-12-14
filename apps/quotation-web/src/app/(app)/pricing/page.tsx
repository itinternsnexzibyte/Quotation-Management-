'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Calculator, Pencil, Plus } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  Field,
  Input,
  PageHeader,
  RequirePermission,
  Select,
  Tabs,
  errorMessage,
  formatDate,
  formatMoney,
  formatQty,
  get,
  post,
  qs,
  useAuth,
  useToast,
} from '@nexzi/ui';
import { RuleDialog, ruleLabel } from '@/components/rule-dialog';
import { PriceVersionDialog } from '@/components/price-version-dialog';
import type { PriceVersion, PricingRule, Product, Totals } from '@/lib/types';

interface Overview {
  templateId: string;
  templates: { id: string; name: string }[];
  rows: { product: Product; current: PriceVersion | null; next: PriceVersion | null; rule: { id: string; name: string; scope: string; gstRate: string; clientApproved: boolean } | null }[];
}

export default function PricingPage() {
  const [tab, setTab] = useState<'prices' | 'rules'>('prices');
  return (
    <RequirePermission permission="pricing.view">
      <PageHeader
        title="Pricing management"
        description="Approved prices are versioned with effective dates; calculation rules define discounts, GST, freight and rounding. Every change is audited and never alters issued quotations."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Pricing management' }]}
      />
      <Tabs
        tabs={[
          { id: 'prices', label: 'Price list' },
          { id: 'rules', label: 'Calculation rules' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-5">{tab === 'prices' ? <PriceList /> : <Rules />}</div>
    </RequirePermission>
  );
}

function PriceList() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [templateId, setTemplateId] = useState('');
  const [editing, setEditing] = useState<Overview['rows'][number] | null>(null);
  const q = useQuery({ queryKey: ['pricing-overview', templateId], queryFn: () => get<Overview>(`/pricing/overview${qs({ templateId: templateId || undefined })}`) });
  const missing = q.data?.rows.filter((r) => r.product.status === 'ACTIVE' && (!r.current || !r.rule)).length ?? 0;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          Rules shown for template
          <Select value={templateId || q.data?.templateId || ''} onChange={(e) => setTemplateId(e.target.value)} className="w-44" aria-label="Template">
            {q.data?.templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </label>
        {missing > 0 && <Badge tone="warning">{missing} active product(s) cannot be quoted yet</Badge>}
      </div>
      <Card padded={false}>
        <DataTable
          columns={[
            {
              key: 'product',
              header: 'Product',
              render: (r) => (
                <Link href={`/products/${r.product.id}`} className="hover:text-secondary">
                  <span className="block font-medium text-ink">{r.product.name}</span>
                  <span className="block font-mono text-xs text-muted">{r.product.productCode}</span>
                </Link>
              ),
            },
            { key: 'pack', header: 'Pack', render: (r) => `${formatQty(r.product.packageSize)} ${r.product.uom === 'LITRE' ? 'L' : 'kg'}` },
            { key: 'list', header: 'List', align: 'right', render: (r) => (r.current ? `₹${formatMoney(r.current.listPrice)}` : '—') },
            { key: 'unit', header: 'Unit', align: 'right', render: (r) => (r.current ? <span className="font-medium">₹{formatMoney(r.current.unitPrice)}</span> : <Badge tone="warning">No price</Badge>) },
            { key: 'disc', header: 'Disc.', align: 'right', render: (r) => (r.current ? `${formatQty(r.current.discountPercent)}%` : '—') },
            { key: 'since', header: 'Version', render: (r) => (r.current ? `v${r.current.version} · from ${formatDate(r.current.effectiveFrom)}` : '—') },
            { key: 'next', header: 'Scheduled', render: (r) => (r.next ? <Badge tone="info">₹{formatMoney(r.next.unitPrice)} from {formatDate(r.next.effectiveFrom)}</Badge> : '—') },
            {
              key: 'rule',
              header: 'Rule (GST)',
              render: (r) =>
                r.rule ? (
                  <span className="text-xs">
                    {r.rule.name} · {formatQty(r.rule.gstRate)}%{!r.rule.clientApproved && <Badge tone="warning" className="ml-1">Provisional</Badge>}
                  </span>
                ) : (
                  <Badge tone="danger">No rule</Badge>
                ),
            },
            {
              key: 'act',
              header: <span className="sr-only">Actions</span>,
              render: (r) =>
                can('pricing.manage') ? (
                  <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setEditing(r)}>
                    Price
                  </Button>
                ) : null,
            },
          ]}
          rows={q.data?.rows}
          rowKey={(r) => r.product.id}
          loading={q.isLoading}
          error={q.isError ? errorMessage(q.error) : null}
          onRetry={() => void q.refetch()}
          caption="Current approved prices"
          empty={<span>No products yet. Add products first, then their prices.</span>}
        />
      </Card>
      {editing && (
        <PriceVersionDialog
          product={editing.product}
          current={editing.current}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ['pricing-overview'] });
            void qc.invalidateQueries({ queryKey: ['catalog'] });
          }}
        />
      )}
    </>
  );
}

function Rules() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const rules = useQuery({ queryKey: ['pricing-rules'], queryFn: () => get<PricingRule[]>('/pricing-rules') });
  const products = useQuery({ queryKey: ['products-all'], queryFn: () => get<{ items: Product[] }>('/products?pageSize=100&sortBy=name&sortDir=asc') });
  const templates = useQuery({ queryKey: ['pricing-overview', ''], queryFn: () => get<Overview>('/pricing/overview') });
  const [editing, setEditing] = useState<PricingRule | 'new' | null>(null);
  const [approve, setApprove] = useState<PricingRule | null>(null);
  const [simulate, setSimulate] = useState<PricingRule | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['pricing-rules'] }), qc.invalidateQueries({ queryKey: ['pricing-overview'] }), qc.invalidateQueries({ queryKey: ['catalog'] })]);

  return (
    <>
      <Alert tone="warning" className="mb-4" title="Rules awaiting client confirmation are marked “Provisional”">
        Quotations calculated with a provisional rule carry a provisional mark on the document. Mark a rule client-approved only after its results match the client’s sample quotations.
      </Alert>
      <div className="mb-3 flex justify-end">
        {can('pricing.manage') && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>
            New rule
          </Button>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {rules.data?.map((r) => (
          <Card
            key={r.id}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {r.name}
                {r.clientApproved ? <Badge tone="success">Client-approved</Badge> : <Badge tone="warning">Provisional</Badge>}
                {!r.active && <Badge>Inactive</Badge>}
              </span>
            }
            actions={
              <span className="flex gap-1">
                <Button size="sm" variant="ghost" icon={<Calculator className="h-3.5 w-3.5" />} onClick={() => setSimulate(r)}>
                  Simulate
                </Button>
                {can('pricing.manage') && (
                  <>
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(r)}>
                      Edit
                    </Button>
                    {!r.clientApproved && (
                      <Button size="sm" variant="ghost" icon={<BadgeCheck className="h-3.5 w-3.5" />} onClick={() => setApprove(r)}>
                        Approve
                      </Button>
                    )}
                  </>
                )}
              </span>
            }
          >
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted">Applies to</dt>
              <dd>{r.scope === 'GLOBAL' ? 'All products' : r.scope === 'PRODUCT' ? `Product: ${r.product?.name}` : `Template: ${r.template?.name}`}</dd>
              <dt className="text-muted">Base / basis</dt>
              <dd>
                {ruleLabel.basePrice[r.basePrice]} · {r.priceBasis === 'PER_PACK' ? 'per pack' : 'per L/kg'}
              </dd>
              <dt className="text-muted">Discount</dt>
              <dd>{r.discountMode === 'NONE' ? 'None' : `Percent${r.maxDiscountPercent ? `, max ${formatQty(r.maxDiscountPercent)}%` : ''}`}</dd>
              <dt className="text-muted">GST</dt>
              <dd>{r.gstMode === 'NOT_APPLICABLE' ? 'Not applicable' : `${formatQty(r.gstRate)}% ${r.gstMode === 'INCLUSIVE' ? 'inclusive' : 'exclusive'}`}</dd>
              <dt className="text-muted">Freight</dt>
              <dd>
                {ruleLabel.freightMode[r.freightMode]}
                {r.freightValue ? ` (${r.freightValue})` : ''}
              </dd>
              <dt className="text-muted">Rounding</dt>
              <dd>
                {ruleLabel.roundingRule[r.roundingRule]}
                {r.roundGrandTotal ? ', grand total to ₹1' : ''}
              </dd>
              <dt className="text-muted">Effective</dt>
              <dd>
                {formatDate(r.effectiveFrom)} → {r.effectiveTo ? formatDate(r.effectiveTo) : 'open'}
              </dd>
            </dl>
            {r.notes && <p className="mt-3 rounded-lg bg-surface p-2 text-xs text-muted">{r.notes}</p>}
          </Card>
        ))}
        {rules.data?.length === 0 && (
          <Card>
            <p className="text-sm text-muted">No rules yet. Without a rule no product can be quoted.</p>
          </Card>
        )}
      </div>
      {editing && (
        <RuleDialog
          rule={editing === 'new' ? null : editing}
          products={(products.data?.items ?? []).map((p) => ({ id: p.id, name: `${p.name} (${p.productCode})` }))}
          templates={templates.data?.templates ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={approve !== null}
        onClose={() => setApprove(null)}
        title={`Mark “${approve?.name}” as client-approved?`}
        message="Confirm that quotations calculated with this rule match the client’s sample quotations. The evidence is recorded in the audit log."
        confirmLabel="Mark approved"
        reason={{ label: 'Evidence (samples checked, who confirmed, when)', minLength: 5 }}
        loading={busy}
        onConfirm={async (evidence) => {
          setBusy(true);
          try {
            await post(`/pricing-rules/${approve!.id}/client-approval`, { approved: true, evidence });
            toast.success('Rule marked client-approved.');
            setApprove(null);
            await refresh();
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
      {simulate && <SimulateDialog rule={simulate} onClose={() => setSimulate(null)} />}
    </>
  );
}

function SimulateDialog({ rule, onClose }: { rule: PricingRule; onClose: () => void }) {
  const [v, setV] = useState({ quantity: '1', packageSize: '20', listPrice: '1000', unitPrice: '1000', discountPercent: '0' });
  const [res, setRes] = useState<{ lines: Record<string, string>[]; totals: Totals } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    try {
      setRes(await post(`/pricing-rules/${rule.id}/simulate`, v));
      setErr(null);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <Dialog open onClose={onClose} title={`Simulate — ${rule.name}`} width="lg" footer={<Button onClick={() => void run()} icon={<Calculator className="h-4 w-4" />}>Calculate</Button>}>
      <p className="mb-3 text-sm text-muted">Enter a line from one of the client’s sample quotations and compare the result.</p>
      <div className="grid gap-3 sm:grid-cols-5">
        {(['quantity', 'packageSize', 'listPrice', 'unitPrice', 'discountPercent'] as const).map((k) => (
          <Field key={k} label={{ quantity: 'Quantity', packageSize: 'Pack size', listPrice: 'List price', unitPrice: 'Unit price', discountPercent: 'Discount %' }[k]} htmlFor={`s-${k}`}>
            <Input id={`s-${k}`} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      {err && <Alert tone="danger" className="mt-3">{err}</Alert>}
      {res && (
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border border-line bg-surface p-4 text-sm">
          {[
            ['Discount per unit', res.lines[0].discountPerUnit],
            ['Landing price', res.lines[0].landingPrice],
            ['Gross', res.lines[0].grossAmount],
            ['Discount', res.lines[0].discountAmount],
            ['Taxable', res.lines[0].taxableAmount],
            ['GST', res.totals.gstTotal],
            ['Freight', res.totals.freightTotal],
            ['Round off', res.totals.roundOff],
          ].map(([l, x]) => (
            <div key={l} className="contents">
              <dt className="text-muted">{l}</dt>
              <dd className="text-right tabular-nums">{x}</dd>
            </div>
          ))}
          <dt className="font-medium">Grand total</dt>
          <dd className="text-right font-semibold tabular-nums text-primary">₹{formatMoney(res.totals.grandTotal)}</dd>
        </dl>
      )}
    </Dialog>
  );
}
