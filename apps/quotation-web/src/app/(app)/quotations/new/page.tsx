'use client';
import { PageHeader, RequirePermission } from '@nexzi/ui';
import { QuotationBuilder } from '@/components/quotation-builder';

export default function NewQuotationPage() {
  return (
    <RequirePermission permission="quotations.create">
      <PageHeader title="Create quotation" description="Select the customer and products. Pricing, GST and totals are applied from the approved masters." breadcrumbs={[{ label: 'Quotations', href: '/quotations' }, { label: 'Create' }]} />
      <QuotationBuilder />
    </RequirePermission>
  );
}
