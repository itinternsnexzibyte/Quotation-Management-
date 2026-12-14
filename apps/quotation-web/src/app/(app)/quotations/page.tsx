'use client';
import { FilePlus2 } from 'lucide-react';
import { ButtonLink, PageHeader, RequirePermission, useAuth } from '@nexzi/ui';
import { QuotationTable } from '@/components/quotation-table';

export default function QuotationsPage() {
  const { can } = useAuth();
  return (
    <RequirePermission permission={['quotations.create', 'quotations.view_all']}>
      <PageHeader
        title="Quotations"
        description={can('quotations.view_all') ? 'Every draft and issued quotation.' : 'Drafts and quotations you created.'}
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Quotations' }]}
        actions={can('quotations.create') ? <ButtonLink href="/quotations/new" icon={<FilePlus2 className="h-4 w-4" />}>Create quotation</ButtonLink> : undefined}
      />
      <QuotationTable mode="working" />
    </RequirePermission>
  );
}
