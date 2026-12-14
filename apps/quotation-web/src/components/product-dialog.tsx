'use client';
import { useState } from 'react';
import { ApiError, Button, Dialog, Field, Input, Select, Textarea, errorMessage, formatQty, post, put, useToast } from '@nexzi/ui';
import type { Product } from '@/lib/types';

const QTY = /^\d+(\.\d{1,3})?$/;

/** Create or edit a product master record. Prices are managed separately as versions. */
export function ProductDialog({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved: (p: Product) => void }) {
  const toast = useToast();
  const [v, setV] = useState({
    productCode: product?.productCode ?? '',
    name: product?.name ?? '',
    description: product?.description ?? '',
    packageSize: product ? formatQty(product.packageSize) : '',
    uom: product?.uom ?? 'LITRE',
    moq: product ? formatQty(product.moq) : '',
    status: product?.status ?? 'ACTIVE',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(v.productCode.trim())) e.productCode = 'Use letters, digits and . _ / - only.';
    if (v.name.trim().length < 2) e.name = 'Enter the product name.';
    if (v.description.trim().length < 2) e.description = 'Enter the approved description.';
    if (!QTY.test(v.packageSize) || Number(v.packageSize) <= 0) e.packageSize = 'Enter a package size greater than zero.';
    if (!QTY.test(v.moq) || Number(v.moq) <= 0) e.moq = 'Enter a minimum order quantity greater than zero.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const saved = product ? await put<Product>(`/products/${product.id}`, v) : await post<Product>('/products', v);
      toast.success(product ? 'Product updated.' : `Product ${saved.productCode} created.`);
      onSaved(saved);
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
      title={product ? `Edit ${product.productCode}` : 'Add product'}
      width="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            {product ? 'Save changes' : 'Create product'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Product code" htmlFor="p-code" required error={errors.productCode}>
          <Input id="p-code" value={v.productCode} onChange={set('productCode')} maxLength={40} className="uppercase" invalid={Boolean(errors.productCode)} />
        </Field>
        <Field label="Status" htmlFor="p-status">
          <Select id="p-status" value={v.status} onChange={set('status')}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </Field>
        <Field label="Product name" htmlFor="p-name" required error={errors.name} className="sm:col-span-2">
          <Input id="p-name" value={v.name} onChange={set('name')} maxLength={200} invalid={Boolean(errors.name)} />
        </Field>
        <Field label="Description (as printed on the quotation)" htmlFor="p-desc" required error={errors.description} className="sm:col-span-2">
          <Textarea id="p-desc" rows={3} value={v.description} onChange={set('description')} maxLength={4000} invalid={Boolean(errors.description)} />
        </Field>
        <Field label="Package size" htmlFor="p-size" required error={errors.packageSize}>
          <Input id="p-size" inputMode="decimal" value={v.packageSize} onChange={set('packageSize')} invalid={Boolean(errors.packageSize)} />
        </Field>
        <Field label="Unit of measure" htmlFor="p-uom" required>
          <Select id="p-uom" value={v.uom} onChange={set('uom')}>
            <option value="LITRE">Litre (L)</option>
            <option value="KG">Kilogram (kg)</option>
          </Select>
        </Field>
        <Field label="Minimum order quantity" htmlFor="p-moq" required error={errors.moq} hint="In packs, as entered on quotation lines.">
          <Input id="p-moq" inputMode="decimal" value={v.moq} onChange={set('moq')} invalid={Boolean(errors.moq)} />
        </Field>
      </div>
    </Dialog>
  );
}
