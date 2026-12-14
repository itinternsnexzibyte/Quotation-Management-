'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, LayoutTemplate } from 'lucide-react';
import { Alert, Badge, Card, ErrorState, PageHeader, RequirePermission, Skeleton, StatusBadge, errorMessage, formatDate, get } from '@nexzi/ui';
import type { Template } from '@/lib/types';

export default function TemplatesPage() {
  const q = useQuery({ queryKey: ['templates'], queryFn: () => get<Template[]>('/templates') });
  return (
    <RequirePermission permission="templates.manage">
      <PageHeader
        title="Templates"
        description="Quotation formats are versioned. Issued quotations keep the exact version they were issued with; publishing a new version only affects new quotations."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Templates' }]}
      />
      {q.data?.some((t) => !t.published?.clientApproved) && (
        <Alert tone="warning" className="mb-5" title="Provisional layouts in use">
          The original Castrol and Tegutec formats have not been supplied yet. Documents are generated with a clearly marked provisional layout until a version reproducing the approved original is published and
          approved.
        </Alert>
      )}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      <div className="grid gap-5 md:grid-cols-2">
        {q.isLoading && [0, 1].map((i) => <Skeleton key={i} className="h-48" />)}
        {q.data?.map((t) => (
          <Link key={t.id} href={`/templates/${t.id}`} className="group">
            <Card className="h-full transition-shadow group-hover:shadow-lg">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-mist text-primary">
                  <LayoutTemplate className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-ink">{t.name}</h2>
                    {!t.active && <Badge>Inactive</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted">{t.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    {t.published ? (
                      <>
                        <Badge tone="brand">Published v{t.published.version}</Badge>
                        {t.published.clientApproved ? <Badge tone="success">Client-approved</Badge> : <Badge tone="warning">Provisional</Badge>}
                        <span className="text-xs text-muted">since {formatDate(t.published.publishedAt)}</span>
                      </>
                    ) : (
                      <Badge tone="danger">No published version</Badge>
                    )}
                    {t.versions.some((v) => v.status === 'DRAFT') && <StatusBadge status="DRAFT" label="Draft in progress" />}
                  </div>
                  <p className="mt-3 text-xs text-muted">{t.quotationCount} quotation(s) · {t.versions.length} version(s)</p>
                </div>
                <ArrowRight className="h-5 w-5 text-muted transition-transform group-hover:translate-x-1" aria-hidden />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </RequirePermission>
  );
}
