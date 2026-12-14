'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { Alert, ApiError, Button, Card, Checkbox, ErrorState, Field, Input, PageHeader, RequirePermission, Select, Spinner, Textarea, errorMessage, get, post, put, useAuth, useToast } from '@nexzi/ui';
import type { Settings } from '@/lib/types';

export default function SettingsPage() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => get<Settings>('/settings') });
  return (
    <RequirePermission permission="settings.manage">
      <PageHeader title="Settings" description="Company details, quotation numbering, defaults and optional reports. Every change is validated and recorded in the audit log." breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Settings' }]} />
      {q.isLoading && <Spinner />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {q.data && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Company initial={q.data.company} />
          <Numbering initial={q.data.numbering} />
          <Defaults initial={q.data.quotationDefaults} />
          <Reports initial={q.data.reports} />
        </div>
      )}
    </RequirePermission>
  );
}

function useSave<K extends keyof Settings>(key: K) {
  const qc = useQueryClient();
  const toast = useToast();
  const { refresh } = useAuth();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async (value: Settings[K]) => {
    setSaving(true);
    setErrors({});
    try {
      await put(`/settings/${key}`, value);
      await Promise.all([qc.invalidateQueries({ queryKey: ['settings'] }), qc.invalidateQueries({ queryKey: ['settings-public'] }), refresh()]);
      toast.success('Settings saved.');
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fieldMap());
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  return { save, saving, errors };
}

function Company({ initial }: { initial: Settings['company'] }) {
  const [v, setV] = useState(initial);
  const s = useSave('company');
  return (
    <Card title="Company (quotation header)">
      <div className="grid gap-4">
        <Field label="Company name" htmlFor="co-name" error={s.errors.name}>
          <Input id="co-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Address (one line per row)" htmlFor="co-addr" error={s.errors.addressLines}>
          <Textarea id="co-addr" rows={3} value={v.addressLines.join('\n')} onChange={(e) => setV({ ...v, addressLines: e.target.value.split('\n') })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="GSTIN" htmlFor="co-gst" error={s.errors.gstin}>
            <Input id="co-gst" value={v.gstin} onChange={(e) => setV({ ...v, gstin: e.target.value.toUpperCase() })} maxLength={15} />
          </Field>
          <Field label="Phone" htmlFor="co-phone" error={s.errors.phone}>
            <Input id="co-phone" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="co-email" error={s.errors.email}>
            <Input id="co-email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          </Field>
          <Field label="Website" htmlFor="co-web" error={s.errors.website}>
            <Input id="co-web" value={v.website} onChange={(e) => setV({ ...v, website: e.target.value })} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button icon={<Save className="h-4 w-4" />} loading={s.saving} onClick={() => void s.save({ ...v, addressLines: v.addressLines.map((l) => l.trim()).filter(Boolean) })}>
            Save
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Numbering({ initial }: { initial: Settings['numbering'] }) {
  const [v, setV] = useState(initial);
  const [example, setExample] = useState<{ example: string; next: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const s = useSave('numbering');
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        setExample(await post('/settings/numbering/preview', { pattern: v.pattern, sequencePadding: v.sequencePadding, companyCode: v.companyCode, engineerCode: 'RK' }));
        setPreviewError(null);
      } catch (e) {
        setPreviewError(errorMessage(e));
      }
    }, 300);
    return () => clearTimeout(t);
  }, [v.pattern, v.sequencePadding, v.companyCode]);
  return (
    <Card title="Quotation numbering">
      {!initial.confirmed && (
        <Alert tone="warning" className="mb-4" title="Awaiting client confirmation">
          The specification gives the format “engineer code + company code + date + daily sequence”. Exact codes, separators, reset rule and revision numbering must be confirmed by the client.
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pattern" htmlFor="nb-pattern" error={s.errors.pattern} hint="Tokens: {ENG} engineer code, {CMP} company code, {YYYY} {YY} {MM} {DD} date (IST), {SEQ} sequence." className="sm:col-span-2">
          <Input id="nb-pattern" value={v.pattern} onChange={(e) => setV({ ...v, pattern: e.target.value })} className="font-mono" />
        </Field>
        <Field label="Company code" htmlFor="nb-cmp" error={s.errors.companyCode}>
          <Input id="nb-cmp" value={v.companyCode} onChange={(e) => setV({ ...v, companyCode: e.target.value })} maxLength={20} />
        </Field>
        <Field label="Sequence digits" htmlFor="nb-pad" error={s.errors.sequencePadding}>
          <Input id="nb-pad" type="number" min={1} max={8} value={v.sequencePadding} onChange={(e) => setV({ ...v, sequencePadding: Number(e.target.value) })} />
        </Field>
        <Field label="Sequence restarts" htmlFor="nb-reset" error={s.errors.resetPolicy}>
          <Select id="nb-reset" value={v.resetPolicy} onChange={(e) => setV({ ...v, resetPolicy: e.target.value as Settings['numbering']['resetPolicy'] })}>
            <option value="DAILY">Every day</option>
            <option value="MONTHLY">Every month</option>
            <option value="YEARLY">Every year</option>
            <option value="NEVER">Never</option>
          </Select>
        </Field>
        <Field label="Revisions" htmlFor="nb-rev" error={s.errors.revisionMode}>
          <Select id="nb-rev" value={v.revisionMode} onChange={(e) => setV({ ...v, revisionMode: e.target.value as Settings['numbering']['revisionMode'] })}>
            <option value="SUFFIX">Original number + suffix</option>
            <option value="NEW_NUMBER">A new number</option>
          </Select>
        </Field>
        {v.revisionMode === 'SUFFIX' && (
          <Field label="Revision suffix" htmlFor="nb-suffix" error={s.errors.revisionSuffix} hint="Must contain {REV}, e.g. -R{REV}">
            <Input id="nb-suffix" value={v.revisionSuffix} onChange={(e) => setV({ ...v, revisionSuffix: e.target.value })} className="font-mono" />
          </Field>
        )}
        <div className="rounded-lg border border-line bg-surface p-3 text-sm sm:col-span-2">
          {previewError ? (
            <span className="text-danger">{previewError}</span>
          ) : example ? (
            <>
              Example for engineer code RK: <span className="font-mono font-semibold text-primary">{example.example}</span>, then <span className="font-mono">{example.next}</span>
              {v.revisionMode === 'SUFFIX' && <span className="text-muted"> · revision 1: <span className="font-mono">{example.example + v.revisionSuffix.replace('{REV}', '1')}</span></span>}
            </>
          ) : (
            'Preview…'
          )}
        </div>
        <div className="sm:col-span-2">
          <Checkbox label="The client has confirmed this format" checked={v.confirmed} onChange={(e) => setV({ ...v, confirmed: e.target.checked })} />
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button icon={<Save className="h-4 w-4" />} loading={s.saving} onClick={() => void s.save(v)}>
          Save
        </Button>
      </div>
    </Card>
  );
}

function Defaults({ initial }: { initial: Settings['quotationDefaults'] }) {
  const [v, setV] = useState({ ...initial, priceValidityDays: initial.priceValidityDays === null ? '' : String(initial.priceValidityDays) });
  const s = useSave('quotationDefaults');
  return (
    <Card title="Quotation defaults">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Default price validity (days)" htmlFor="df-valid" error={s.errors.priceValidityDays} hint="Leave empty if not confirmed by the client.">
          <Input id="df-valid" inputMode="numeric" value={v.priceValidityDays} onChange={(e) => setV({ ...v, priceValidityDays: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="“Expiring soon” window (days)" htmlFor="df-exp" error={s.errors.expiringWithinDays}>
          <Input id="df-exp" type="number" min={1} max={90} value={v.expiringWithinDays} onChange={(e) => setV({ ...v, expiringWithinDays: Number(e.target.value) })} />
        </Field>
        <Field label="Customer ID prefix" htmlFor="df-prefix" error={s.errors.customerCodePrefix}>
          <Input id="df-prefix" value={v.customerCodePrefix} onChange={(e) => setV({ ...v, customerCodePrefix: e.target.value })} />
        </Field>
        <Field label="Customer ID digits" htmlFor="df-pad" error={s.errors.customerCodePadding}>
          <Input id="df-pad" type="number" min={1} max={10} value={v.customerCodePadding} onChange={(e) => setV({ ...v, customerCodePadding: Number(e.target.value) })} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end">
        <Button icon={<Save className="h-4 w-4" />} loading={s.saving} onClick={() => void s.save({ ...v, priceValidityDays: v.priceValidityDays === '' ? null : Number(v.priceValidityDays) })}>
          Save
        </Button>
      </div>
    </Card>
  );
}

function Reports({ initial }: { initial: Settings['reports'] }) {
  const [v, setV] = useState(initial);
  const s = useSave('reports');
  return (
    <Card title="Optional reports">
      <Checkbox label="Enable the product-wise summary report (only if the client requests it)" checked={v.productSummaryEnabled} onChange={(e) => setV({ productSummaryEnabled: e.target.checked })} />
      <div className="mt-4 flex justify-end">
        <Button icon={<Save className="h-4 w-4" />} loading={s.saving} onClick={() => void s.save(v)}>
          Save
        </Button>
      </div>
    </Card>
  );
}
