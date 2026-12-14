'use client';
import { use, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ErrorState, PageHeader, RequirePermission, Spinner, StatusBadge, errorMessage, get } from '@nexzi/ui';
import { QuotationBuilder } from '@/components/quotation-builder';
import type { QuotationDetail } from '@/lib/types';

export default function EditQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const q = useQuery({ queryKey: ['quotation', id], queryFn: () => get<QuotationDetail>(`/quotations/${id}`), staleTime: 0, gcTime: 0 });
  useEffect(() => {
    if (q.data && q.data.status !== 'DRAFT') router.replace(`/quotations/${id}`);
  }, [q.data, id, router]);
  return (
    <RequirePermission permission="quotations.create">
      <PageHeader
        title={q.data?.revisionOf ? `Revise ${q.data.revisionOf.quotationNumber}` : 'Edit draft'}
        badge={q.data ? <StatusBadge status={q.data.status} /> : undefined}
        breadcrumbs={[{ label: 'Quotations', href: '/quotations' }, { label: 'Draft', href: `/quotations/${id}` }, { label: 'Edit' }]}
      />
      {q.isLoading && <Spinner />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {q.data && q.data.status === 'DRAFT' && <QuotationBuilder key={q.data.id} existing={q.data} />}
    </RequirePermission>
  );
}
