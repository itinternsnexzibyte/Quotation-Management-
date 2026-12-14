'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Card, Checkbox, Input, PageHeader, RequirePermission, post, useToast } from '@nexzi/ui';
import { CustomerForm, toFormValue, toPayload } from '@/components/customer-form';

interface NewContact {
  key: number;
  name: string;
  designation: string;
  phone: string;
  email: string;
  isPrimary: boolean;
}

export default function NewCustomerPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const [contacts, setContacts] = useState<NewContact[]>([{ key: 1, name: '', designation: '', phone: '', email: '', isPrimary: true }]);
  const setC = (key: number, patch: Partial<NewContact>) => setContacts((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : patch.isPrimary ? { ...c, isPrimary: false } : c)));

  return (
    <RequirePermission permission="customers.manage">
      <PageHeader title="Add customer" description="The customer ID is generated automatically." breadcrumbs={[{ label: 'Customers', href: '/customers' }, { label: 'Add' }]} />
      <Card>
        <CustomerForm
          initial={toFormValue()}
          submitLabel="Create customer"
          onCancel={() => router.push('/customers')}
          onSubmit={async (v) => {
            const filled = contacts.filter((c) => c.name.trim());
            const created = await post<{ id: string; customerCode: string }>('/customers', {
              ...toPayload(v),
              contacts: filled.map(({ key: _k, ...c }) => ({ ...c, designation: c.designation || null, phone: c.phone || null, email: c.email || null })),
            });
            void qc.invalidateQueries({ queryKey: ['customers'] });
            void qc.invalidateQueries({ queryKey: ['customer-options'] });
            toast.success(`Customer ${created.customerCode} created.`);
            router.push(`/customers/${created.id}`);
          }}
          extra={
            <div>
              <h3 className="mb-2 text-sm font-semibold text-ink">Contact persons</h3>
              <div className="space-y-2">
                {contacts.map((c, i) => (
                  <div key={c.key} className="grid items-center gap-2 rounded-lg border border-line p-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]">
                    <Input aria-label={`Contact ${i + 1} name`} placeholder="Name" value={c.name} onChange={(e) => setC(c.key, { name: e.target.value })} />
                    <Input aria-label={`Contact ${i + 1} designation`} placeholder="Designation" value={c.designation} onChange={(e) => setC(c.key, { designation: e.target.value })} />
                    <Input aria-label={`Contact ${i + 1} phone`} placeholder="Phone" value={c.phone} onChange={(e) => setC(c.key, { phone: e.target.value })} />
                    <Input aria-label={`Contact ${i + 1} email`} placeholder="Email" type="email" value={c.email} onChange={(e) => setC(c.key, { email: e.target.value })} />
                    <Checkbox label="Primary" checked={c.isPrimary} onChange={(e) => setC(c.key, { isPrimary: e.target.checked })} />
                    <button type="button" aria-label={`Remove contact ${i + 1}`} onClick={() => setContacts((cs) => cs.filter((x) => x.key !== c.key))} className="fx-btn flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <Button variant="subtle" size="sm" className="mt-2" icon={<Plus className="h-4 w-4" />} onClick={() => setContacts((cs) => [...cs, { key: Date.now(), name: '', designation: '', phone: '', email: '', isPrimary: cs.length === 0 }])}>
                Add contact
              </Button>
            </div>
          }
        />
      </Card>
    </RequirePermission>
  );
}
