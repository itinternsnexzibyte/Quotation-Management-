'use client';
import { useState } from 'react';
import { ApiError, Button, Field, Input, Select, Textarea, errorMessage, useToast } from '@nexzi/ui';
import type { Customer } from '@/lib/types';

export interface CustomerFormValue {
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  gstin: string;
  phone: string;
  email: string;
  defaultPaymentTerms: string;
  defaultDeliveryTerms: string;
  notes: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export const toFormValue = (c?: Customer): CustomerFormValue => ({
  companyName: c?.companyName ?? '',
  addressLine1: c?.addressLine1 ?? '',
  addressLine2: c?.addressLine2 ?? '',
  city: c?.city ?? '',
  state: c?.state ?? '',
  pincode: c?.pincode ?? '',
  country: c?.country ?? 'India',
  gstin: c?.gstin ?? '',
  phone: c?.phone ?? '',
  email: c?.email ?? '',
  defaultPaymentTerms: c?.defaultPaymentTerms ?? '',
  defaultDeliveryTerms: c?.defaultDeliveryTerms ?? '',
  notes: c?.notes ?? '',
  status: c?.status ?? 'ACTIVE',
});

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Shared create/edit form for the customer master. The API repeats every check. */
export function CustomerForm({ initial, submitLabel, onSubmit, onCancel, extra }: { initial: CustomerFormValue; submitLabel: string; onSubmit: (v: CustomerFormValue) => Promise<void>; onCancel?: () => void; extra?: React.ReactNode }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const set = (k: keyof CustomerFormValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (v.companyName.trim().length < 2) e.companyName = 'Enter the company name.';
    if (v.addressLine1.trim().length < 3) e.addressLine1 = 'Enter the address.';
    if (v.gstin && !GSTIN_RE.test(v.gstin.trim().toUpperCase())) e.gstin = 'Enter a valid 15-character GSTIN.';
    if (v.pincode && !/^\d{6}$/.test(v.pincode.trim())) e.pincode = 'PIN code must be 6 digits.';
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email.trim())) e.email = 'Enter a valid email address.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || saving) return;
    setSaving(true);
    try {
      await onSubmit({ ...v, gstin: v.gstin.trim().toUpperCase() });
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fieldMap());
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Company name" htmlFor="companyName" required error={errors.companyName} className="md:col-span-2">
          <Input id="companyName" value={v.companyName} onChange={set('companyName')} maxLength={200} invalid={Boolean(errors.companyName)} />
        </Field>
        <Field label="Address line 1" htmlFor="addressLine1" required error={errors.addressLine1}>
          <Input id="addressLine1" value={v.addressLine1} onChange={set('addressLine1')} maxLength={200} invalid={Boolean(errors.addressLine1)} />
        </Field>
        <Field label="Address line 2" htmlFor="addressLine2" error={errors.addressLine2}>
          <Input id="addressLine2" value={v.addressLine2} onChange={set('addressLine2')} maxLength={200} />
        </Field>
        <Field label="City" htmlFor="city" error={errors.city}>
          <Input id="city" value={v.city} onChange={set('city')} maxLength={80} />
        </Field>
        <Field label="State" htmlFor="state" error={errors.state}>
          <Input id="state" value={v.state} onChange={set('state')} maxLength={80} />
        </Field>
        <Field label="PIN code" htmlFor="pincode" error={errors.pincode}>
          <Input id="pincode" inputMode="numeric" value={v.pincode} onChange={set('pincode')} maxLength={6} invalid={Boolean(errors.pincode)} />
        </Field>
        <Field label="Country" htmlFor="country" error={errors.country}>
          <Input id="country" value={v.country} onChange={set('country')} maxLength={60} />
        </Field>
        <Field label="GSTIN" htmlFor="gstin" error={errors.gstin} hint="15 characters, e.g. 36AABCU9603R1ZM">
          <Input id="gstin" value={v.gstin} onChange={set('gstin')} maxLength={15} className="uppercase" invalid={Boolean(errors.gstin)} />
        </Field>
        <Field label="Status" htmlFor="status">
          <Select id="status" value={v.status} onChange={set('status')}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </Field>
        <Field label="Phone" htmlFor="phone" error={errors.phone}>
          <Input id="phone" value={v.phone} onChange={set('phone')} maxLength={40} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" value={v.email} onChange={set('email')} maxLength={200} invalid={Boolean(errors.email)} />
        </Field>
        <Field label="Default payment terms" htmlFor="defaultPaymentTerms" error={errors.defaultPaymentTerms}>
          <Textarea id="defaultPaymentTerms" rows={2} value={v.defaultPaymentTerms} onChange={set('defaultPaymentTerms')} maxLength={1000} />
        </Field>
        <Field label="Default delivery terms" htmlFor="defaultDeliveryTerms" error={errors.defaultDeliveryTerms}>
          <Textarea id="defaultDeliveryTerms" rows={2} value={v.defaultDeliveryTerms} onChange={set('defaultDeliveryTerms')} maxLength={1000} />
        </Field>
        <Field label="Internal notes" htmlFor="notes" error={errors.notes} className="md:col-span-2">
          <Textarea id="notes" rows={2} value={v.notes} onChange={set('notes')} maxLength={2000} />
        </Field>
      </div>
      {extra}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Sends empty strings as null so optional fields are cleared rather than stored blank. */
export const toPayload = (v: CustomerFormValue) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' && x.trim() === '' && k !== 'companyName' && k !== 'addressLine1' ? null : x]));
