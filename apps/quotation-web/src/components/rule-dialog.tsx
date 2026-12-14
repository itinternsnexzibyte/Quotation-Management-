'use client';
import { useState } from 'react';
import { ApiError, Alert, Button, Checkbox, Dialog, Field, Input, Select, Textarea, errorMessage, post, put, todayIso, useToast } from '@nexzi/ui';
import type { PricingRule } from '@/lib/types';

const LABELS = {
  basePrice: { UNIT_PRICE: 'Unit price', LIST_PRICE: 'List price' },
  priceBasis: { PER_PACK: 'Per pack (quantity × price)', PER_UOM: 'Per litre / kg (quantity × pack size × price)' },
  discountMode: { NONE: 'No discount', PERCENT: 'Percentage discount' },
  gstMode: { EXCLUSIVE: 'Added on top (exclusive)', INCLUSIVE: 'Included in price', NOT_APPLICABLE: 'Not applicable' },
  freightMode: {
    NOT_APPLICABLE: 'Not applicable',
    INCLUDED: 'Included (stated on document)',
    EXTRA_AT_ACTUALS: 'Extra at actuals (stated on document)',
    FIXED_PER_QUOTATION: 'Fixed amount per quotation',
    PER_UNIT: 'Amount per unit',
    PERCENT_OF_TAXABLE: 'Percentage of taxable value',
  },
  roundingRule: { HALF_UP: 'Half up', HALF_EVEN: 'Half even (banker’s)', UP: 'Always up', DOWN: 'Always down' },
} as const;

export const ruleLabel = LABELS;

type Opt = { id: string; name: string };

export function RuleDialog({ rule, products, templates, onClose, onSaved }: { rule: PricingRule | null; products: Opt[]; templates: Opt[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState({
    name: rule?.name ?? '',
    scope: rule?.scope ?? 'GLOBAL',
    productId: rule?.productId ?? '',
    templateId: rule?.templateId ?? '',
    basePrice: rule?.basePrice ?? 'UNIT_PRICE',
    priceBasis: rule?.priceBasis ?? 'PER_PACK',
    discountMode: rule?.discountMode ?? 'PERCENT',
    maxDiscountPercent: rule?.maxDiscountPercent ?? '',
    gstMode: rule?.gstMode ?? 'EXCLUSIVE',
    gstRate: rule?.gstRate ?? '',
    freightMode: rule?.freightMode ?? 'NOT_APPLICABLE',
    freightValue: rule?.freightValue ?? '',
    freightGstApplicable: rule?.freightGstApplicable ?? false,
    unitScale: String(rule?.unitScale ?? 2),
    roundingRule: rule?.roundingRule ?? 'HALF_UP',
    roundGrandTotal: rule?.roundGrandTotal ?? false,
    effectiveFrom: rule?.effectiveFrom ?? todayIso(),
    effectiveTo: rule?.effectiveTo ?? '',
    active: rule?.active ?? true,
    notes: rule?.notes ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const needsFreightValue = ['FIXED_PER_QUOTATION', 'PER_UNIT', 'PERCENT_OF_TAXABLE'].includes(v.freightMode);

  const save = async () => {
    if (v.gstMode !== 'NOT_APPLICABLE' && v.gstRate === '') return setErrors({ gstRate: 'Enter the GST rate.' });
    setSaving(true);
    try {
      const body = {
        ...v,
        productId: v.scope === 'PRODUCT' ? v.productId || null : null,
        templateId: v.scope === 'TEMPLATE' ? v.templateId || null : null,
        maxDiscountPercent: v.maxDiscountPercent === '' ? null : v.maxDiscountPercent,
        gstRate: v.gstRate === '' ? '0' : v.gstRate,
        freightValue: needsFreightValue ? v.freightValue || null : null,
        unitScale: Number(v.unitScale),
        effectiveTo: v.effectiveTo || null,
        notes: v.notes || null,
      };
      if (rule) await put(`/pricing-rules/${rule.id}`, body);
      else await post('/pricing-rules', body);
      toast.success(rule ? 'Rule updated.' : 'Rule created.');
      onSaved();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fieldMap());
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const sel = (k: keyof typeof LABELS, label: string) => (
    <Field label={label} htmlFor={`r-${k}`} error={errors[k]}>
      <Select id={`r-${k}`} value={v[k] as string} onChange={set(k)}>
        {Object.entries(LABELS[k]).map(([val, l]) => (
          <option key={val} value={val}>
            {l}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={rule ? `Edit rule — ${rule.name}` : 'New pricing rule'}
      width="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Save rule
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="warning">Rules are data, not code. Configure them from the client’s confirmed GST, discount, freight and rounding rules, then verify with Simulate against their sample quotations before marking them client-approved.</Alert>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Rule name" htmlFor="r-name" required error={errors.name} className="md:col-span-2">
            <Input id="r-name" value={v.name} onChange={set('name')} maxLength={120} />
          </Field>
          <Field label="Applies to" htmlFor="r-scope" error={errors.scope}>
            <Select id="r-scope" value={v.scope} onChange={set('scope')}>
              <option value="GLOBAL">All products (global)</option>
              <option value="TEMPLATE">One template</option>
              <option value="PRODUCT">One product</option>
            </Select>
          </Field>
          {v.scope === 'PRODUCT' && (
            <Field label="Product" htmlFor="r-productId" required error={errors.productId} className="md:col-span-3">
              <Select id="r-productId" value={v.productId} onChange={set('productId')}>
                <option value="">Choose…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {v.scope === 'TEMPLATE' && (
            <Field label="Template" htmlFor="r-templateId" required error={errors.templateId} className="md:col-span-3">
              <Select id="r-templateId" value={v.templateId} onChange={set('templateId')}>
                <option value="">Choose…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {sel('basePrice', 'Base price')}
          {sel('priceBasis', 'Quantity basis')}
          {sel('discountMode', 'Discount')}
          <Field label="Maximum discount % (overrides)" htmlFor="r-max" error={errors.maxDiscountPercent} hint="Empty = no limit beyond 100%.">
            <Input id="r-max" inputMode="decimal" value={v.maxDiscountPercent} onChange={set('maxDiscountPercent')} disabled={v.discountMode === 'NONE'} />
          </Field>
          {sel('gstMode', 'GST')}
          <Field label="GST rate %" htmlFor="r-gst" required={v.gstMode !== 'NOT_APPLICABLE'} error={errors.gstRate}>
            <Input id="r-gst" inputMode="decimal" value={v.gstRate} onChange={set('gstRate')} disabled={v.gstMode === 'NOT_APPLICABLE'} />
          </Field>
          {sel('freightMode', 'Freight')}
          <Field label="Freight value" htmlFor="r-fv" error={errors.freightValue} hint={v.freightMode === 'PERCENT_OF_TAXABLE' ? 'Percent' : 'Rupees'}>
            <Input id="r-fv" inputMode="decimal" value={v.freightValue} onChange={set('freightValue')} disabled={!needsFreightValue} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label="GST applies to freight" checked={v.freightGstApplicable} onChange={(e) => setV({ ...v, freightGstApplicable: e.target.checked })} disabled={!needsFreightValue} />
          </div>
          {sel('roundingRule', 'Rounding')}
          <Field label="Decimals on per-unit discount" htmlFor="r-scale" error={errors.unitScale}>
            <Select id="r-scale" value={v.unitScale} onChange={set('unitScale')}>
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label="Round grand total to whole rupees" checked={v.roundGrandTotal} onChange={(e) => setV({ ...v, roundGrandTotal: e.target.checked })} />
          </div>
          <Field label="Effective from" htmlFor="r-from" required error={errors.effectiveFrom}>
            <Input id="r-from" type="date" value={v.effectiveFrom} onChange={set('effectiveFrom')} />
          </Field>
          <Field label="Effective to" htmlFor="r-to" error={errors.effectiveTo}>
            <Input id="r-to" type="date" value={v.effectiveTo} onChange={set('effectiveTo')} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label="Active" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
          </div>
          <Field label="Notes (source of the rule, approval reference)" htmlFor="r-notes" className="md:col-span-3">
            <Textarea id="r-notes" rows={2} value={v.notes} onChange={set('notes')} maxLength={1000} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
