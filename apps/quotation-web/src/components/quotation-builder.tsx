'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Eye, FileCheck2, Lock, MonitorSmartphone, Plus, RotateCcw, Save, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Alert, ApiError, Badge, Button, Card, ConfirmDialog, Dialog, Field, Input, Select, Skeleton, Textarea, errorMessage, formatMoney, formatQty, post, put, todayIso, useAuth, useToast } from '@nexzi/ui';
import { isPhoneViewport, useCatalog, useCustomerOptions, useQuotationPermissions } from '@/lib/hooks';
import type { CalcLine, CatalogProduct, PreviewResult, QuotationDetail } from '@/lib/types';
import { DocumentFrame } from './document-frame';
import { DEFAULT_TABLE_CONFIG, LiveQuotationPreview, type LivePreviewLine, type TableStyleConfig } from './live-quotation-preview';

interface Row {
  key: string;
  productId: string;
  quantity: string;
  /** Only sent when the user may override pricing and changed the value. */
  unitPrice?: string;
  discountPercent?: string;
  customValues?: Record<string, string>;
}

interface FormState {
  customerId: string;
  contactId: string;
  templateId: string;
  subject: string;
  reference: string;
  customerInquiry: string;
  quotationDate: string;
  deliveryTerms: string;
  paymentTerms: string;
  priceValidityDays: string;
  additionalNotes: string;
  rows: Row[];
}

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()));
const emptyRow = (): Row => ({ key: newKey(), productId: '', quantity: '' });

function fromDetail(q: QuotationDetail): FormState {
  return {
    customerId: q.customerId,
    contactId: q.contactId ?? '',
    templateId: q.templateId,
    subject: q.subject,
    reference: q.reference ?? '',
    customerInquiry: q.customerInquiry ?? '',
    quotationDate: q.quotationDate,
    deliveryTerms: q.deliveryTerms ?? '',
    paymentTerms: q.paymentTerms ?? '',
    priceValidityDays: q.priceValidityDays ? String(q.priceValidityDays) : '',
    additionalNotes: q.additionalNotes ?? '',
    rows: q.items.length
      ? q.items.map((i) => ({ key: i.id, productId: i.productId, quantity: formatQty(i.quantity), ...(i.priceOverridden ? { unitPrice: i.unitPrice, discountPercent: i.discountPercent } : {}) }))
      : [emptyRow()],
  };
}

const QTY_RE = /^\d+(\.\d{1,3})?$/;

/**
 * Create / edit a draft. Every figure shown comes from the server's calculation; the browser
 * never computes or sends totals. Approved prices are read-only unless the user may override them.
 */
export function QuotationBuilder({ existing }: { existing?: QuotationDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const perms = useQuotationPermissions();
  const customers = useCustomerOptions();
  const [form, setForm] = useState<FormState>(() =>
    existing
      ? fromDetail(existing)
      : { customerId: '', contactId: '', templateId: '', subject: '', reference: '', customerInquiry: '', quotationDate: todayIso(), deliveryTerms: '', paymentTerms: '', priceValidityDays: '', additionalNotes: '', rows: [emptyRow()] },
  );
  const [tableConfig, setTableConfig] = useState<TableStyleConfig>(DEFAULT_TABLE_CONFIG);
  const [showTableEditor, setShowTableEditor] = useState(true);
  const catalog = useCatalog(form.templateId || undefined);
  const [draftId, setDraftId] = useState<string | null>(existing?.id ?? null);
  const requestId = useRef(newKey());
  const [dirty, setDirty] = useState(false);
  const [calc, setCalc] = useState<PreviewResult | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [calculating, setCalculating] = useState(false);
  const [busy, setBusy] = useState<null | 'save' | 'issue' | 'preview'>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const check = () => setPhone(isPhoneViewport());
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Default to the first template once the catalogue loads.
  useEffect(() => {
    if (!form.templateId && catalog.data?.templates.length) setForm((f) => ({ ...f, templateId: catalog.data!.templates[0].id }));
  }, [catalog.data, form.templateId]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const canEditTerms = perms.data?.canEditTerms ?? false;
  const canOverride = perms.data?.canOverridePrice ?? false;
  const customer = customers.data?.find((c) => c.id === form.customerId);
  const products = useMemo(() => new Map((catalog.data?.products ?? []).map((p) => [p.id, p])), [catalog.data]);

  const update = (patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };
  const updateRow = (key: string, patch: Partial<Row>) => {
    setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
    setDirty(true);
  };

  const chooseCustomer = (id: string) => {
    const c = customers.data?.find((x) => x.id === id);
    const primary = c?.contacts.find((x) => x.isPrimary) ?? c?.contacts[0];
    update({ customerId: id, contactId: primary?.id ?? '', paymentTerms: c?.defaultPaymentTerms ?? '', deliveryTerms: c?.defaultDeliveryTerms ?? '' });
  };

  const payload = useCallback(
    (f: FormState, forCalc = false) => {
      const rows = f.rows.filter((r) => r.productId && (forCalc ? QTY_RE.test(r.quantity) && Number(r.quantity) > 0 : true));
      return {
        customerId: f.customerId,
        contactId: f.contactId || null,
        templateId: f.templateId,
        subject: f.subject.trim() || (forCalc ? 'Preview' : ''),
        reference: f.reference || null,
        customerInquiry: f.customerInquiry || null,
        quotationDate: f.quotationDate,
        // Terms are sent only when the user may edit them; otherwise the server applies the defaults.
        ...(canEditTerms ? { deliveryTerms: f.deliveryTerms || null, paymentTerms: f.paymentTerms || null, priceValidityDays: f.priceValidityDays ? Number(f.priceValidityDays) : null } : {}),
        additionalNotes: f.additionalNotes || null,
        items: rows.map((r) => ({
          productId: r.productId,
          quantity: r.quantity,
          ...(canOverride && r.unitPrice !== undefined && r.unitPrice !== '' ? { unitPrice: r.unitPrice } : {}),
          ...(canOverride && r.discountPercent !== undefined && r.discountPercent !== '' ? { discountPercent: r.discountPercent } : {}),
        })),
      };
    },
    [canEditTerms, canOverride],
  );

  // Live server-side calculation, debounced.
  const calcSeq = useRef(0);
  useEffect(() => {
    if (!form.customerId || !form.templateId || !perms.data || phone) return;
    const seq = ++calcSeq.current;
    const t = setTimeout(async () => {
      setCalculating(true);
      try {
        const res = await post<PreviewResult>('/quotations/preview', { ...payload(form, true), includeDocument: false });
        if (seq !== calcSeq.current) return;
        setCalc(res);
        setCalcError(null);
        setFieldErrors({});
      } catch (e) {
        if (seq !== calcSeq.current) return;
        setCalcError(errorMessage(e));
        setFieldErrors(e instanceof ApiError ? e.fieldMap() : {});
      } finally {
        if (seq === calcSeq.current) setCalculating(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [form, payload, perms.data, phone]);

  // Map calculated lines back to the visible rows (only rows that were sent are calculated).
  const calcByKey = useMemo(() => {
    const map = new Map<string, CalcLine>();
    if (!calc) return map;
    const sent = form.rows.filter((r) => r.productId && QTY_RE.test(r.quantity) && Number(r.quantity) > 0);
    sent.forEach((r, i) => {
      const line = calc.calculation.lines[i];
      if (line && line.productId === r.productId) map.set(r.key, line);
    });
    return map;
  }, [calc, form.rows]);

  const rowError = (key: string, field: string) => {
    const sent = form.rows.filter((r) => r.productId && QTY_RE.test(r.quantity) && Number(r.quantity) > 0);
    const i = sent.findIndex((r) => r.key === key);
    return i >= 0 ? fieldErrors[`items.${i}.${field}`] : undefined;
  };

  const localErrors = (): string | null => {
    if (!form.customerId) return 'Choose a customer.';
    if (!form.templateId) return 'Choose a template.';
    if (!form.subject.trim()) return 'Enter the subject.';
    for (const [i, r] of form.rows.entries()) {
      if (!r.productId && !r.quantity) continue;
      if (!r.productId) return `Line ${i + 1}: choose a product.`;
      if (!QTY_RE.test(r.quantity) || Number(r.quantity) <= 0) return `Line ${i + 1}: enter a quantity greater than zero (up to 3 decimals).`;
    }
    return null;
  };

  const saveDraft = async (navigate = true): Promise<string | null> => {
    const problem = localErrors();
    if (problem) {
      toast.error(problem);
      return null;
    }
    const body = { ...payload(form), items: payload(form).items.filter((i) => i.productId) };
    try {
      const saved = draftId ? await put<QuotationDetail>(`/quotations/${draftId}`, body) : await post<QuotationDetail>('/quotations', { ...body, clientRequestId: requestId.current });
      setDraftId(saved.id);
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ['quotations'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      if (!draftId && navigate) router.replace(`/quotations/${saved.id}/edit`, { scroll: false });
      return saved.id;
    } catch (e) {
      setFieldErrors(e instanceof ApiError ? e.fieldMap() : {});
      toast.error(errorMessage(e));
      return null;
    }
  };

  const onSave = async () => {
    setBusy('save');
    const id = await saveDraft();
    setBusy(null);
    if (id) toast.success('Draft saved.');
  };

  const onPreview = async () => {
    const problem = localErrors();
    if (problem) return toast.error(problem);
    setBusy('preview');
    try {
      const res = await post<PreviewResult>('/quotations/preview', { ...payload(form), includeDocument: true });
      setPreviewHtml(res.html ?? null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onIssue = async () => {
    setConfirmIssue(false);
    setBusy('issue');
    try {
      const id = await saveDraft(false);
      if (!id) return;
      const issued = await post<QuotationDetail>(`/quotations/${id}/issue`);
      void qc.invalidateQueries();
      if (issued.pdfError) toast.error(`Issued as ${issued.quotationNumber}, but the PDF could not be generated yet: ${issued.pdfError}`);
      else toast.success(`Quotation ${issued.quotationNumber} issued.`);
      router.push(`/quotations/${id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (phone) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <MonitorSmartphone className="h-10 w-10 text-secondary" aria-hidden />
          <h2 className="text-lg font-semibold text-ink">Please use a desktop or tablet</h2>
          <p className="max-w-md text-sm text-muted">Creating quotations and working with pricing is not available on phones. You can still view and download issued quotations here.</p>
        </div>
      </Card>
    );
  }

  const totals = calc?.calculation.totals;
  const quotable = (catalog.data?.products ?? []).filter((p) => p.quotable);
  const usedIds = new Set(form.rows.map((r) => r.productId));
  const provisional = calc ? !calc.templateApproved || !calc.calculation.rulesApproved : false;
  const selectedContact = customer?.contacts.find((c) => c.id === form.contactId);
  const customerAddressLines = customer
    ? [customer.addressLine1, customer.addressLine2, [customer.city, customer.state].filter(Boolean).join(', '), customer.pincode].filter((v): v is string => Boolean(v && v.trim()))
    : [];

  const liveLines: LivePreviewLine[] = form.rows.map((r, idx) => {
    const p = products.get(r.productId);
    const calcLine = calcByKey.get(r.key);
    return {
      lineNo: idx + 1,
      productCode: p?.productCode ?? '',
      productName: p?.name ?? '',
      description: p?.description ?? '',
      packageSize: p?.packageSize ?? '',
      uom: p?.uom ?? 'LITRE',
      quantity: r.quantity,
      unitPrice: r.unitPrice ?? calcLine?.unitPrice ?? p?.price?.unitPrice ?? '',
      gstRate: calcLine?.gstRate ?? p?.rule?.gstRate,
      customValues: r.customValues,
    };
  });

  const freightSummary = calc?.calculation.freightNotes.length
    ? calc.calculation.freightNotes.map((n) => (n === 'INCLUDED' ? 'Included in price' : 'Extra at actuals')).join(', ')
    : totals && Number(totals.freightTotal) > 0
      ? `₹ ${formatMoney(totals.freightTotal)}`
      : 'FOC for 5 Barrels or more';

  const updateColumn = (id: string, patch: { label?: string; width?: number }) => {
    setTableConfig((cfg) => ({
      ...cfg,
      columns: cfg.columns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const setRowCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(50, Math.floor(nextCount) || 1));
    setForm((f) => {
      if (clamped === f.rows.length) return f;
      const rows =
        clamped > f.rows.length
          ? [...f.rows, ...Array.from({ length: clamped - f.rows.length }, () => emptyRow())]
          : f.rows.slice(0, clamped);
      return { ...f, rows };
    });
    setDirty(true);
  };

  const setColumnCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(12, Math.floor(nextCount) || 1));
    setTableConfig((cfg) => {
      if (clamped === cfg.columns.length) return cfg;
      if (clamped < cfg.columns.length) {
        return { ...cfg, columns: cfg.columns.slice(0, clamped) };
      }
      const nextCols = [...cfg.columns];
      while (nextCols.length < clamped) {
        const idx = nextCols.length;
        const def = DEFAULT_TABLE_CONFIG.columns[idx];
        if (def && !nextCols.some((c) => c.id === def.id)) {
          nextCols.push({ ...def });
        } else {
          nextCols.push({ id: `custom-${idx + 1}`, label: `Column ${idx + 1}`, width: 12, custom: true });
        }
      }
      return { ...cfg, columns: nextCols };
    });
  };

  const customColumns = tableConfig.columns.filter((c) => c.custom);

  return (
    <div className="space-y-6">
      {existing?.revisionOf && (
        <Alert tone="info" title={`Revision ${existing.revisionNo} of ${existing.revisionOf.quotationNumber}`}>
          The original stays issued until this revision is issued; then it becomes “Superseded”. Approved prices are applied again when you issue.
        </Alert>
      )}

      {/* Side-by-Side Split Studio: Left = Editor Fields, Right = Instant Live S R ENGINEERS Preview */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Customer">
              <div className="grid gap-4">
                <Field label="Customer" htmlFor="customerId" required error={fieldErrors.customerId}>
                  {customers.isLoading ? (
                    <Skeleton className="h-10" />
                  ) : (
                    <Select id="customerId" value={form.customerId} onChange={(e) => chooseCustomer(e.target.value)} invalid={Boolean(fieldErrors.customerId)}>
                      <option value="">Select a customer…</option>
                      {customers.data?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.companyName} ({c.customerCode})
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Contact person" htmlFor="contactId" error={fieldErrors.contactId}>
                  <Select id="contactId" value={form.contactId} onChange={(e) => update({ contactId: e.target.value })} disabled={!customer}>
                    <option value="">{customer ? 'No contact person' : 'Choose a customer first'}</option>
                    {customer?.contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.designation ? ` — ${c.designation}` : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                {customer && (
                  <div className="rounded-lg border border-line bg-surface p-3 text-xs">
                    <div className="font-semibold text-ink">{customer.companyName}</div>
                    <div className="text-muted">{customerAddressLines.join(' · ')}</div>
                    <div className="mt-1 text-muted">GSTIN: {customer.gstin ?? '—'}</div>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Quotation">
              <div className="grid gap-4">
                <Field label="Template" htmlFor="templateId" required error={fieldErrors.templateId}>
                  <Select id="templateId" value={form.templateId} onChange={(e) => update({ templateId: e.target.value })}>
                    {catalog.data?.templates.map((t) => (
                      <option key={t.id} value={t.id} disabled={!t.published}>
                        {t.name}
                        {!t.published ? ' (no published version)' : t.published.clientApproved ? '' : ' — provisional layout'}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Quotation date" htmlFor="quotationDate" required error={fieldErrors.quotationDate}>
                  <Input id="quotationDate" type="date" value={form.quotationDate} onChange={(e) => update({ quotationDate: e.target.value })} />
                </Field>
                <Field label="Quotation number" locked="Assigned automatically when the quotation is issued">
                  <Input value={existing?.quotationNumber ?? 'Assigned on issue'} disabled readOnly />
                </Field>
              </div>
            </Card>
          </div>

          <Card title="Details">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Subject" htmlFor="subject" required error={fieldErrors.subject} className="md:col-span-2">
                <Input id="subject" value={form.subject} maxLength={300} onChange={(e) => update({ subject: e.target.value })} placeholder="e.g. Quotation for Castrol Lubricants" invalid={Boolean(fieldErrors.subject)} />
              </Field>
              <Field label="Reference" htmlFor="reference" error={fieldErrors.reference}>
                <Input id="reference" value={form.reference} maxLength={300} onChange={(e) => update({ reference: e.target.value })} placeholder="Customer enquiry / reference" />
              </Field>
              <Field label="Your Enquiry / Customer inquiry" htmlFor="customerInquiry" error={fieldErrors.customerInquiry}>
                <Textarea id="customerInquiry" rows={2} value={form.customerInquiry} maxLength={4000} onChange={(e) => update({ customerInquiry: e.target.value })} placeholder="Shown in the 'Your Enquiry' column" />
              </Field>
            </div>
          </Card>

          <Card
            title="Products"
            actions={
              <div className="flex items-center gap-2">
                <Button size="sm" variant="subtle" icon={<SlidersHorizontal className="h-3.5 w-3.5" />} onClick={() => setShowTableEditor((s) => !s)}>
                  {showTableEditor ? 'Hide table layout' : 'Edit table size & columns'}
                </Button>
              </div>
            }
            padded={false}
          >
            {/* Editable Product Table Rows × Columns, Size, Column Names, and Column Widths */}
            {showTableEditor && (
              <div className="border-b border-line bg-mist/45 px-4 py-3.5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">Customize Table (Rows × Columns, Size &amp; Headers)</span>
                  <button
                    type="button"
                    onClick={() => setTableConfig(DEFAULT_TABLE_CONFIG)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-cobalt hover:bg-white hover:text-primary"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset columns
                  </button>
                </div>

                {/* Editable Rows × Columns grid stepper */}
                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-accent/35 bg-white px-3 py-2">
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-primary">Grid Size</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-muted">Rows</span>
                    <button
                      type="button"
                      aria-label="Decrease rows"
                      onClick={() => setRowCount(form.rows.length - 1)}
                      disabled={form.rows.length <= 1}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-sm font-bold text-primary hover:bg-mist disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      aria-label="Number of rows"
                      min={1}
                      max={50}
                      value={form.rows.length}
                      onChange={(e) => setRowCount(Number(e.target.value))}
                      className="h-7 w-14 rounded-md border border-line bg-white px-2 text-center text-xs font-bold text-primary focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Increase rows"
                      onClick={() => setRowCount(form.rows.length + 1)}
                      disabled={form.rows.length >= 50}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-sm font-bold text-primary hover:bg-mist disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-sm font-bold text-accent-ink" aria-hidden>×</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-muted">Columns</span>
                    <button
                      type="button"
                      aria-label="Decrease columns"
                      onClick={() => setColumnCount(tableConfig.columns.length - 1)}
                      disabled={tableConfig.columns.length <= 1}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-sm font-bold text-primary hover:bg-mist disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      aria-label="Number of columns"
                      min={1}
                      max={12}
                      value={tableConfig.columns.length}
                      onChange={(e) => setColumnCount(Number(e.target.value))}
                      className="h-7 w-14 rounded-md border border-line bg-white px-2 text-center text-xs font-bold text-primary focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Increase columns"
                      onClick={() => setColumnCount(tableConfig.columns.length + 1)}
                      disabled={tableConfig.columns.length >= 12}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-sm font-bold text-primary hover:bg-mist disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="mb-3 grid gap-3 sm:grid-cols-3">
                  <label className="block text-xs">
                    <span className="flex justify-between font-medium text-muted">
                      <span>Table width</span>
                      <span className="font-semibold text-primary">{tableConfig.tableWidth}%</span>
                    </span>
                    <input
                      type="range"
                      min={70}
                      max={100}
                      value={tableConfig.tableWidth}
                      onChange={(e) => setTableConfig((c) => ({ ...c, tableWidth: Number(e.target.value) }))}
                      className="mt-1 w-full accent-primary"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="flex justify-between font-medium text-muted">
                      <span>Font size</span>
                      <span className="font-semibold text-primary">{tableConfig.fontSize}px</span>
                    </span>
                    <input
                      type="range"
                      min={8.5}
                      max={15}
                      step={0.5}
                      value={tableConfig.fontSize}
                      onChange={(e) => setTableConfig((c) => ({ ...c, fontSize: Number(e.target.value) }))}
                      className="mt-1 w-full accent-primary"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="flex justify-between font-medium text-muted">
                      <span>Row spacing</span>
                      <span className="font-semibold text-primary">{tableConfig.cellPadding}px</span>
                    </span>
                    <input
                      type="range"
                      min={3}
                      max={14}
                      value={tableConfig.cellPadding}
                      onChange={(e) => setTableConfig((c) => ({ ...c, cellPadding: Number(e.target.value) }))}
                      className="mt-1 w-full accent-primary"
                    />
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {tableConfig.columns.map((col) => (
                    <div key={col.id} className="flex items-center gap-1.5 rounded-lg border border-line bg-white px-2 py-1.5">
                      <input
                        type="text"
                        aria-label={`Column name for ${col.id}`}
                        value={col.label}
                        onChange={(e) => updateColumn(col.id, { label: e.target.value })}
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-ink focus:outline-none"
                      />
                      <input
                        type="number"
                        aria-label={`Column width percentage for ${col.label}`}
                        min={4}
                        max={60}
                        value={col.width}
                        onChange={(e) => updateColumn(col.id, { width: Math.max(4, Math.min(60, Number(e.target.value) || 4)) })}
                        className="w-12 rounded border border-line bg-surface px-1.5 py-0.5 text-right text-xs font-semibold text-primary focus:border-primary focus:outline-none"
                      />
                      <span className="text-[10px] font-semibold text-muted">%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {catalog.isLoading ? (
              <div className="p-5">
                <Skeleton className="h-24" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px] text-sm">
              <caption className="sr-only">Quotation lines</caption>
              <thead className="border-b border-line bg-surface text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-10 px-4 py-2.5">#</th>
                  <th className="px-2 py-2.5">Product</th>
                  <th className="px-2 py-2.5">Pack / UOM</th>
                  <th className="w-28 px-2 py-2.5">Quantity</th>
                  <th className="w-32 px-2 py-2.5 text-right">Unit price</th>
                  <th className="w-24 px-2 py-2.5 text-right">Disc. %</th>
                  <th className="px-2 py-2.5 text-right">Taxable</th>
                  <th className="px-2 py-2.5 text-right">GST</th>
                  <th className="px-2 py-2.5 text-right">Line total</th>
                  {customColumns.map((col) => (
                    <th key={col.id} className="w-32 px-2 py-2.5">
                      {col.label}
                    </th>
                  ))}
                  <th className="w-10 px-2 py-2.5">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {form.rows.map((r, i) => {
                    const p = products.get(r.productId);
                    const line = calcByKey.get(r.key);
                    const qtyErr = rowError(r.key, 'quantity');
                    const prodErr = rowError(r.key, 'productId');
                    const priceErr = rowError(r.key, 'unitPrice') ?? rowError(r.key, 'discountPercent') ?? rowError(r.key, 'listPrice');
                    return (
                      <motion.tr
                        key={r.key}
                        layout={!reduce}
                        initial={reduce ? false : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12 }}
                        transition={{ duration: 0.18 }}
                        className="border-b border-line align-top last:border-0"
                      >
                        <td className="px-4 py-3 text-muted">{i + 1}</td>
                        <td className="px-2 py-2">
                          <Select aria-label={`Line ${i + 1} product`} value={r.productId} invalid={Boolean(prodErr)} onChange={(e) => updateRow(r.key, { productId: e.target.value, unitPrice: undefined, discountPercent: undefined })}>
                            <option value="">Select a product…</option>
                            {quotable.map((x) => (
                              <option key={x.id} value={x.id} disabled={usedIds.has(x.id) && x.id !== r.productId}>
                                {x.name} ({x.productCode})
                              </option>
                            ))}
                            {p && !p.quotable && <option value={p.id}>{p.name} — not quotable</option>}
                          </Select>
                          {p && <p className="mt-1 line-clamp-2 max-w-[340px] text-xs text-muted">{p.description}</p>}
                          {prodErr && <p className="mt-1 text-xs text-danger">{prodErr}</p>}
                          {p && !p.quotable && <NotQuotable p={p} />}
                        </td>
                        <td className="px-2 py-3 text-muted">
                          {p ? `${formatQty(p.packageSize)} ${p.uom === 'LITRE' ? 'L' : 'kg'}` : '—'}
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            aria-label={`Line ${i + 1} quantity`}
                            inputMode="decimal"
                            value={r.quantity}
                            invalid={Boolean(qtyErr)}
                            onChange={(e) => updateRow(r.key, { quantity: e.target.value.replace(/[^\d.]/g, '') })}
                            placeholder="1"
                            className="text-right"
                          />
                          {qtyErr && <p className="mt-1 text-xs text-danger">{qtyErr}</p>}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {canOverride && p?.price ? (
                            <Input aria-label={`Line ${i + 1} unit price`} inputMode="decimal" value={r.unitPrice ?? p.price.unitPrice} onChange={(e) => updateRow(r.key, { unitPrice: e.target.value.replace(/[^\d.]/g, '') })} className="text-right" />
                          ) : (
                            <LockedValue value={p?.price ? `₹${formatMoney(p.price.unitPrice)}` : '—'} />
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {canOverride && p?.price && p.rule?.discountAllowed ? (
                            <Input aria-label={`Line ${i + 1} discount percent`} inputMode="decimal" value={r.discountPercent ?? p.price.discountPercent} onChange={(e) => updateRow(r.key, { discountPercent: e.target.value.replace(/[^\d.]/g, '') })} className="text-right" />
                          ) : (
                            <LockedValue value={p?.price ? `${formatQty(p.price.discountPercent)}%` : '—'} />
                          )}
                          {priceErr && <p className="mt-1 text-left text-xs text-danger">{priceErr}</p>}
                          {line?.priceOverridden && <Badge tone="warning" className="mt-1">Overridden</Badge>}
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">{line ? `₹${formatMoney(line.taxableAmount)}` : '—'}</td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          {line ? (
                            <>
                              ₹{formatMoney(line.gstAmount)}
                              <span className="block text-xs text-muted">{formatQty(line.gstRate)}%</span>
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-2 py-3 text-right font-medium tabular-nums text-ink">{line ? `₹${formatMoney(line.lineTotal)}` : '—'}</td>
                        {customColumns.map((col) => (
                          <td key={col.id} className="px-2 py-2">
                            <Input
                              aria-label={`Line ${i + 1} ${col.label}`}
                              value={r.customValues?.[col.id] ?? ''}
                              onChange={(e) =>
                                updateRow(r.key, {
                                  customValues: { ...(r.customValues ?? {}), [col.id]: e.target.value },
                                })
                              }
                              placeholder={col.label}
                            />
                          </td>
                        ))}
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            aria-label={`Remove line ${i + 1}`}
                            onClick={() => update({ rows: form.rows.length > 1 ? form.rows.filter((x) => x.key !== r.key) : [emptyRow()] })}
                            className="fx-btn flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <Button variant="subtle" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => update({ rows: [...form.rows, emptyRow()] })} disabled={form.rows.length >= 50}>
            Add product
          </Button>
          {!canOverride && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Lock className="h-3.5 w-3.5" aria-hidden /> Approved prices and discounts are applied automatically and cannot be changed here.
            </span>
          )}
        </div>
        {calcError && !Object.keys(fieldErrors).some((k) => k.startsWith('items.')) && (
          <div className="px-5 pb-4">
            <Alert tone="warning">{calcError}</Alert>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Terms" className="xl:col-span-2">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Delivery terms" htmlFor="deliveryTerms" locked={canEditTerms ? undefined : 'Customer default — you are not permitted to change terms'} error={fieldErrors.deliveryTerms}>
              <Textarea id="deliveryTerms" rows={2} value={form.deliveryTerms} disabled={!canEditTerms} onChange={(e) => update({ deliveryTerms: e.target.value })} />
            </Field>
            <Field label="Payment terms" htmlFor="paymentTerms" locked={canEditTerms ? undefined : 'Customer default — you are not permitted to change terms'} error={fieldErrors.paymentTerms}>
              <Textarea id="paymentTerms" rows={2} value={form.paymentTerms} disabled={!canEditTerms} onChange={(e) => update({ paymentTerms: e.target.value })} />
            </Field>
            <Field label="Price validity (days)" htmlFor="priceValidityDays" hint="Leave empty when the validity is stated in the template wording." error={fieldErrors.priceValidityDays}>
              <Input id="priceValidityDays" inputMode="numeric" value={form.priceValidityDays} disabled={!canEditTerms} onChange={(e) => update({ priceValidityDays: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            </Field>
            <Field label="Additional notes" htmlFor="additionalNotes" error={fieldErrors.additionalNotes}>
              <Textarea id="additionalNotes" rows={2} value={form.additionalNotes} maxLength={2000} onChange={(e) => update({ additionalNotes: e.target.value })} />
            </Field>
          </div>
        </Card>

        <Card title="Summary">
          {!totals ? (
            <p className="text-sm text-muted">Choose a customer and add products to see the server-calculated totals.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              <SummaryRow label="Subtotal" value={totals.subtotal} />
              {Number(totals.discountTotal) > 0 && <SummaryRow label="Discount" value={`-${totals.discountTotal}`} />}
              <SummaryRow label="Taxable value" value={totals.taxableTotal} />
              <SummaryRow label="GST" value={totals.gstTotal} />
              {Number(totals.freightTotal) > 0 && <SummaryRow label="Freight" value={totals.freightTotal} />}
              {Number(totals.roundOff) !== 0 && <SummaryRow label="Round off" value={totals.roundOff} />}
              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                <dt className="font-medium text-ink">Grand total</dt>
                <motion.dd key={totals.grandTotal} initial={reduce ? false : { scale: 0.96, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="text-2xl font-semibold tabular-nums text-primary">
                  ₹{formatMoney(totals.grandTotal)}
                </motion.dd>
              </div>
              {calc!.calculation.freightNotes.map((n) => (
                <p key={n} className="text-xs text-muted">
                  Freight: {n === 'INCLUDED' ? 'included in the price' : 'extra at actuals'}
                </p>
              ))}
              {provisional && (
                <p className="flex items-start gap-1.5 pt-2 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  Calculation rules or template layout are not yet confirmed by the client; the document will be marked provisional.
                </p>
              )}
            </dl>
          )}
        </Card>
      </div>
        </div>

        {/* RIGHT PANE: Sticky Instant Live S R ENGINEERS Preview */}
        <aside className="min-w-0 lg:sticky lg:top-[128px]">
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-accent/40 bg-[#efe3e7] shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-gradient-to-r from-[#240712] via-[#4a0d20] to-[#2b0714] px-4 py-2.5 text-[#fffaf5]">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em]">
                <span className="fx-live-dot h-2 w-2 rounded-full bg-accent" aria-hidden />
                Live Preview · S R ENGINEERS
              </span>
              <span className="text-[11px] text-haze">
                {calculating ? 'Syncing pricing…' : 'Updates as you type'}
              </span>
            </div>
            <div className="max-h-[calc(100vh-195px)] overflow-y-auto p-3 sm:p-4">
              <LiveQuotationPreview
                quotationNumber={existing?.quotationNumber ?? 'DRAFT'}
                quotationDate={form.quotationDate}
                customerName={customer?.companyName ?? ''}
                customerAddressLines={customerAddressLines}
                customerGstin={customer?.gstin}
                contactName={selectedContact?.name}
                contactDesignation={selectedContact?.designation}
                subject={form.subject}
                reference={form.reference}
                customerInquiry={form.customerInquiry}
                deliveryTerms={form.deliveryTerms}
                paymentTerms={form.paymentTerms}
                priceValidityDays={form.priceValidityDays}
                additionalNotes={form.additionalNotes}
                senderName={user?.name ?? 'Admin'}
                senderPhone={typeof user?.phone === 'string' ? user.phone : null}
                senderEmail={user?.email}
                lines={liveLines}
                freightSummary={freightSummary}
                tableConfig={tableConfig}
              />
            </div>
          </div>
        </aside>
      </div>

      <div className="no-print sticky bottom-0 z-20 -mx-4 border-t border-line bg-white/90 backdrop-blur sm:-mx-6 lg:-mx-8">
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 sm:px-6 lg:px-8">
          {dirty && <span className="mr-auto text-xs text-muted">Unsaved changes</span>}
          <Button variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => router.push(draftId ? `/quotations/${draftId}` : '/quotations')} disabled={busy !== null}>
            Cancel
          </Button>
          <Button variant="secondary" icon={<Eye className="h-4 w-4" />} onClick={() => void onPreview()} loading={busy === 'preview'} disabled={busy !== null && busy !== 'preview'}>
            Preview
          </Button>
          <Button variant="secondary" icon={<Save className="h-4 w-4" />} onClick={() => void onSave()} loading={busy === 'save'} disabled={busy !== null && busy !== 'save'}>
            Save draft
          </Button>
          <Button icon={<FileCheck2 className="h-4 w-4" />} onClick={() => (localErrors() ? toast.error(localErrors()!) : setConfirmIssue(true))} loading={busy === 'issue'} disabled={busy !== null && busy !== 'issue'}>
            Generate quotation
          </Button>
        </div>
      </div>

      <Dialog open={previewHtml !== null} onClose={() => setPreviewHtml(null)} title="Preview — not yet issued" width="xl">
        {previewHtml && <DocumentFrame html={previewHtml} title="Quotation preview" />}
      </Dialog>
      <ConfirmDialog
        open={confirmIssue}
        onClose={() => setConfirmIssue(false)}
        onConfirm={() => void onIssue()}
        title="Generate this quotation?"
        message={
          <span>
            The server re-applies today’s approved pricing, assigns the quotation number and stores the PDF. An issued quotation cannot be edited — changes need a revision.
            {totals && (
              <span className="mt-2 block font-medium text-ink">
                {form.rows.filter((r) => r.productId).length} line(s) · Grand total ₹{formatMoney(totals.grandTotal)}
              </span>
            )}
          </span>
        }
        confirmLabel="Generate quotation"
      />
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums text-ink">₹{formatMoney(value)}</dd>
    </div>
  );
}

function LockedValue({ value }: { value: string }) {
  return (
    <span className="inline-flex h-10 items-center justify-end gap-1.5 tabular-nums text-ink" title="Approved value — set by an administrator in Pricing">
      <Lock className="h-3 w-3 text-muted" aria-hidden />
      {value}
    </span>
  );
}

function NotQuotable({ p }: { p: CatalogProduct }) {
  return <p className="mt-1 text-xs text-danger">{!p.price ? 'No approved price is in force today.' : !p.rule ? 'No pricing rule applies to this product.' : 'Not available for quotation.'}</p>;
}
