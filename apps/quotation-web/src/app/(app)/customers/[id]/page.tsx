'use client';
import { use, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FilePlus2, Pencil, Plus, Star } from 'lucide-react';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  DataTable,
  Dialog,
  ErrorState,
  Field,
  Input,
  KeyValue,
  PageHeader,
  Pagination,
  RequirePermission,
  Spinner,
  StatCard,
  StatusBadge,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  get,
  post,
  put,
  qs,
  useAuth,
  useToast,
  type Page,
} from '@nexzi/ui';
import { CustomerForm, toFormValue, toPayload } from '@/components/customer-form';
import type { Contact, Customer, QuotationListItem } from '@/lib/types';

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can, canAny } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [contact, setContact] = useState<Contact | 'new' | null>(null);
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['customer', id], queryFn: () => get<Customer>(`/customers/${id}`) });
  const canSeeQuotations = canAny('quotations.create', 'quotations.view_all');
  const quotes = useQuery({ queryKey: ['customer-quotations', id, page], enabled: canSeeQuotations, queryFn: () => get<Page<QuotationListItem>>(`/customers/${id}/quotations${qs({ page, pageSize: 10 })}`) });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['customer', id] }), qc.invalidateQueries({ queryKey: ['customers'] }), qc.invalidateQueries({ queryKey: ['customer-options'] })]);

  if (q.isLoading) return <Spinner />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const c = q.data;
  const manage = can('customers.manage');
  const by = c.stats?.byStatus ?? {};

  return (
    <RequirePermission permission="customers.view">
      <PageHeader
        title={c.companyName}
        description={`${c.customerCode}${c.city ? ` · ${c.city}` : ''}`}
        badge={<StatusBadge status={c.status} />}
        breadcrumbs={[{ label: 'Customers', href: '/customers' }, { label: c.customerCode }]}
        actions={
          <div className="flex gap-2">
            {manage && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {can('quotations.create') && c.status === 'ACTIVE' && (
              <ButtonLink href="/quotations/new" icon={<FilePlus2 className="h-4 w-4" />}>
                New quotation
              </ButtonLink>
            )}
          </div>
        }
      />
      {canSeeQuotations && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Issued (current)" value={by.ISSUED ?? 0} />
          <StatCard label="Drafts" value={by.DRAFT ?? 0} />
          <StatCard label="Current issued value" value={`₹${formatMoney(c.stats?.openValue ?? '0')}`} />
          <StatCard label="Last issued" value={c.stats?.lastIssuedAt ? formatDate(c.stats.lastIssuedAt) : '—'} />
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <Card title="Customer details">
            <KeyValue
              items={[
                { label: 'Customer ID', value: <span className="font-mono">{c.customerCode}</span> },
                { label: 'GSTIN', value: c.gstin ? <span className="font-mono">{c.gstin}</span> : <Badge tone="warning">Not recorded</Badge> },
                { label: 'Address', value: [c.addressLine1, c.addressLine2, [c.city, c.state].filter(Boolean).join(', '), c.pincode, c.country].filter(Boolean).join(', ') },
                { label: 'Phone / email', value: [c.phone, c.email].filter(Boolean).join(' · ') || '—' },
                { label: 'Default payment terms', value: c.defaultPaymentTerms ?? '—' },
                { label: 'Default delivery terms', value: c.defaultDeliveryTerms ?? '—' },
                { label: 'Notes', value: c.notes ?? '—' },
                { label: 'Last updated', value: `${formatDateTime(c.updatedAt)}${c.updatedByName ? ` by ${c.updatedByName}` : ''}` },
              ]}
            />
          </Card>
          {canSeeQuotations && (
            <Card title="Quotation history" padded={false}>
              <DataTable
                columns={[
                  { key: 'no', header: 'Quotation No.', render: (r) => <span className="font-medium">{r.quotationNumber ?? 'Draft'}</span> },
                  { key: 'date', header: 'Date', render: (r) => formatDate(r.quotationDate) },
                  { key: 'subject', header: 'Subject', className: 'max-w-[240px] truncate', render: (r) => r.subject },
                  { key: 'total', header: 'Grand total', align: 'right', render: (r) => `₹${formatMoney(r.grandTotal)}` },
                  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.expired ? 'EXPIRED' : r.status} /> },
                ]}
                rows={quotes.data?.items}
                rowKey={(r) => r.id}
                loading={quotes.isLoading}
                error={quotes.isError ? errorMessage(quotes.error) : null}
                rowHref={(r) => `/quotations/${r.id}`}
                caption="Quotations for this customer"
                empty={<span>No quotations for this customer yet.</span>}
              />
              {quotes.data && quotes.data.totalPages > 1 && (
                <div className="px-4 pb-3">
                  <Pagination page={quotes.data.page} totalPages={quotes.data.totalPages} total={quotes.data.total} pageSize={quotes.data.pageSize} onPage={setPage} />
                </div>
              )}
            </Card>
          )}
        </div>
        <Card
          title="Contact persons"
          actions={
            manage ? (
              <Button size="sm" variant="subtle" icon={<Plus className="h-4 w-4" />} onClick={() => setContact('new')}>
                Add
              </Button>
            ) : undefined
          }
        >
          <ul className="divide-y divide-line">
            {(c.contacts ?? []).map((p) => (
              <li key={p.id} className={`flex items-start justify-between gap-3 py-3 ${p.active === false ? 'opacity-60' : ''}`}>
                <div className="min-w-0 text-sm">
                  <div className="flex items-center gap-2 font-medium text-ink">
                    {p.name}
                    {p.isPrimary && (
                      <Badge tone="brand">
                        <Star className="h-3 w-3" aria-hidden /> Primary
                      </Badge>
                    )}
                    {p.active === false && <Badge>Inactive</Badge>}
                  </div>
                  <div className="text-xs text-muted">{[p.designation, p.phone, p.email].filter(Boolean).join(' · ') || '—'}</div>
                </div>
                {manage && (
                  <button aria-label={`Edit ${p.name}`} onClick={() => setContact(p)} className="fx-btn flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-mist hover:text-primary">
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
            {(c.contacts ?? []).length === 0 && <li className="py-3 text-sm text-muted">No contact persons recorded.</li>}
          </ul>
        </Card>
      </div>

      <Dialog open={editing} onClose={() => setEditing(false)} title="Edit customer" width="xl">
        <CustomerForm
          initial={toFormValue(c)}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            await put(`/customers/${id}`, toPayload(v));
            await refresh();
            setEditing(false);
            toast.success('Customer updated.');
          }}
        />
      </Dialog>
      {contact && (
        <ContactDialog
          customerId={id}
          contact={contact === 'new' ? null : contact}
          onClose={() => setContact(null)}
          onSaved={async () => {
            await refresh();
            setContact(null);
          }}
        />
      )}
    </RequirePermission>
  );
}

function ContactDialog({ customerId, contact, onClose, onSaved }: { customerId: string; contact: Contact | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [v, setV] = useState({ name: contact?.name ?? '', designation: contact?.designation ?? '', phone: contact?.phone ?? '', email: contact?.email ?? '', isPrimary: contact?.isPrimary ?? false, active: contact?.active ?? true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (v.name.trim().length < 2) return setErrors({ name: 'Enter the contact name.' });
    setSaving(true);
    try {
      const body = { ...v, designation: v.designation || null, phone: v.phone || null, email: v.email || null };
      if (contact) await put(`/customers/${customerId}/contacts/${contact.id}`, body);
      else await post(`/customers/${customerId}/contacts`, body);
      toast.success(contact ? 'Contact updated.' : 'Contact added.');
      await onSaved();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={contact ? 'Edit contact person' : 'Add contact person'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Name" htmlFor="c-name" required error={errors.name}>
          <Input id="c-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Designation" htmlFor="c-des">
          <Input id="c-des" value={v.designation} onChange={(e) => setV({ ...v, designation: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="c-phone">
            <Input id="c-phone" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="c-email">
            <Input id="c-email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          </Field>
        </div>
        <Checkbox label="Primary contact" checked={v.isPrimary} onChange={(e) => setV({ ...v, isPrimary: e.target.checked })} />
        {contact && <Checkbox label="Active" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />}
      </div>
    </Dialog>
  );
}
