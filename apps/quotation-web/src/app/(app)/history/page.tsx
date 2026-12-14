'use client';
import { PageHeader, RequirePermission } from '@nexzi/ui';
import { QuotationTable } from '@/components/quotation-table';

export default function HistoryPage() {
  return (
    <RequirePermission permission={['quotations.create', 'quotations.view_all']}>
      <PageHeader
        title="Quotation history"
        description="The register of issued, revised, superseded and cancelled quotations. Search by number, customer or product; issued documents open exactly as they were sent."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Quotation history' }]}
      />
      <QuotationTable mode="history" />
    </RequirePermission>
  );
}
