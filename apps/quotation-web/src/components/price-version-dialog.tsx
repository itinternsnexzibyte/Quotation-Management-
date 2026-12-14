'use client';
import { useState } from 'react';
import { ApiError, Alert, Button, Dialog, Field, Input, Textarea, errorMessage, formatMoney, post, todayIso, useToast } from '@nexzi/ui';
import type { PriceVersion, Product } from '@/lib/types';

const MONEY = /^\d+(\.\d{1,2})?$/;

/** Adds a new price version. Earlier versions are never edited, so issued quotations stay reproducible. */
export function PriceVersionDialog({ product, current, onClose, onSaved }: { product: Product; current: PriceVersion | null | undefined; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState({ listPrice: current?.listPrice ?? '', unitPrice: current?.unitPrice ?? '', discountPercent: current?.discountPercent ?? '0', effectiveFrom: todayIso(), note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const e: Record<string, string> = {};
    if (!MONEY.test(v.listPrice)) e.listPrice = 'Enter the list price (up to 2 decimals).';
    if (!MONEY.test(v.unitPrice)) e.unitPrice = 'Enter the unit price (up to 2 decimals).';
    if (!MONEY.test(v.discountPercent) || Number(v.discountPercent) > 100) e.discountPercent = 'Enter a discount between 0 and 100.';
    if (!v.effectiveFrom) e.effectiveFrom = 'Choose the date the price takes effect.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await post(`/products/${product.id}/prices`, { ...v, note: v.note || null });
      toast.success('New price version saved.');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldMap());
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={`New price version — ${product.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Save price version
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {current && (
          <Alert className="sm:col-span-2">
            Current: list ₹{formatMoney(current.listPrice)}, unit ₹{formatMoney(current.unitPrice)}, discount {current.discountPercent}% (v{current.version}). Issued quotations keep the price they were issued with.
          </Alert>
        )}
        <Field label="List price (₹)" htmlFor="pv-list" required error={errors.listPrice}>
          <Input id="pv-list" inputMode="decimal" value={v.listPrice} onChange={(e) => setV({ ...v, listPrice: e.target.value })} invalid={Boolean(errors.listPrice)} />
        </Field>
        <Field label="Unit price (₹)" htmlFor="pv-unit" required error={errors.unitPrice}>
          <Input id="pv-unit" inputMode="decimal" value={v.unitPrice} onChange={(e) => setV({ ...v, unitPrice: e.target.value })} invalid={Boolean(errors.unitPrice)} />
        </Field>
        <Field label="Standard discount (%)" htmlFor="pv-disc" error={errors.discountPercent}>
          <Input id="pv-disc" inputMode="decimal" value={v.discountPercent} onChange={(e) => setV({ ...v, discountPercent: e.target.value })} invalid={Boolean(errors.discountPercent)} />
        </Field>
        <Field label="Effective from" htmlFor="pv-from" required error={errors.effectiveFrom}>
          <Input id="pv-from" type="date" value={v.effectiveFrom} onChange={(e) => setV({ ...v, effectiveFrom: e.target.value })} invalid={Boolean(errors.effectiveFrom)} />
        </Field>
        <Field label="Note / approval reference" htmlFor="pv-note" className="sm:col-span-2">
          <Textarea id="pv-note" rows={2} value={v.note} maxLength={500} onChange={(e) => setV({ ...v, note: e.target.value })} />
        </Field>
      </div>
    </Dialog>
  );
}
