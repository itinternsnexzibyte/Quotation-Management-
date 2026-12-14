'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CalendarClock, FilePen, FilePlus2, FileCheck2, FileText, IndianRupee, Layers, UserPlus, PackagePlus } from 'lucide-react';
import { Alert, ButtonLink, Card, CountUp, EmptyState, ErrorState, PageHeader, Skeleton, StatCard, StatusBadge, errorMessage, formatDate, formatDateTime, formatMoney, get, humanize, useAuth } from '@nexzi/ui';
import { HorizontalBars, StatusDonut, TrendChart } from '@/components/charts';
import type { QuotationListItem } from '@/lib/types';

interface Dashboard {
  scope: 'all' | 'own';
  cards: { total: number; thisMonth: number; draft: number; issued: number; expiringSoon: number; expired: number; expiringWithinDays: number; issuedValue: string };
  statusDistribution: { status: string; count: number }[];
  trend: { month: string; label: string; created: number; issued: number; value: string }[];
  topCustomers: { id: string; companyName: string; customerCode: string; count: number; value: string }[];
  topProducts: { id: string; name: string; productCode: string; count: number; quantity: string; value: string }[];
  recentCreated: QuotationListItem[];
  recentUpdated: QuotationListItem[];
  recentCustomers: { id: string; customerCode: string; companyName: string; city: string | null; createdAt: string }[];
  adminActivity: { id: string; occurredAt: string; actorEmail: string | null; action: string; entity: string; entityId: string | null }[];
}

const item = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } };

export default function DashboardPage() {
  const { user, can, canAny } = useAuth();
  const canQuote = canAny('quotations.create', 'quotations.view_all');
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => get<Dashboard>('/dashboard') });
  const d = q.data;
  const firstName = user?.name?.split(' ')[0] ?? '';

  return (
    <div>
      <PageHeader
        title={`Welcome back${firstName ? `, ${firstName}` : ''}`}
        description={d?.scope === 'own' ? 'Figures below cover the quotations you created.' : 'Figures below cover all quotations.'}
        actions={
          can('quotations.create') ? (
            <ButtonLink href="/quotations/new" icon={<FilePlus2 className="h-4 w-4" />}>
              Create quotation
            </ButtonLink>
          ) : undefined
        }
      />
      {can('settings.manage') && user && user.numberingConfirmed === false && (
        <Alert tone="warning" title="Quotation number format awaits client confirmation" className="mb-5">
          Numbers are issued with the provisional pattern configured in <Link className="underline" href="/settings">Settings → Numbering</Link>. Confirm it there once the client approves the format.
        </Alert>
      )}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {canQuote && (
        <motion.div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6" initial="hidden" animate="show" transition={{ staggerChildren: 0.05 }}>
          {[
            { label: 'Total quotations', value: d?.cards.total, icon: <Layers className="h-4 w-4" />, href: '/quotations' },
            { label: 'This month', value: d?.cards.thisMonth, icon: <CalendarClock className="h-4 w-4" />, href: '/quotations' },
            { label: 'Drafts', value: d?.cards.draft, icon: <FilePen className="h-4 w-4" />, href: '/quotations?status=DRAFT' },
            { label: 'Issued', value: d?.cards.issued, icon: <FileCheck2 className="h-4 w-4" />, href: '/quotations?status=ISSUED' },
            {
              label: 'Expiring soon',
              value: d?.cards.expiringSoon,
              icon: <AlertTriangle className="h-4 w-4" />,
              href: '/quotations?status=ISSUED&sortBy=quotationDate',
              hint: d ? `Within ${d.cards.expiringWithinDays} days · ${d.cards.expired} expired` : undefined,
              tone: d && d.cards.expiringSoon > 0 ? ('attention' as const) : ('default' as const),
            },
            { label: 'Issued value', value: d ? `₹${formatMoney(d.cards.issuedValue)}` : undefined, icon: <IndianRupee className="h-4 w-4" />, hint: 'Current issued quotations' },
          ].map((c) => (
            <motion.div key={c.label} variants={item}>
              {d ? <StatCard label={c.label} value={<CountUp value={c.value} />} icon={c.icon} href={c.href} hint={c.hint} tone={c.tone} /> : <Skeleton className="h-[104px]" />}
            </motion.div>
          ))}
        </motion.div>
      )}

      {canQuote && (
        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card title="Monthly quotation trend" className="xl:col-span-2">
            {d ? d.trend.some((t) => t.created) ? <TrendChart data={d.trend} /> : <EmptyState title="No quotations in the last 12 months" hint="The trend appears once quotations are created." /> : <Skeleton className="h-60" />}
          </Card>
          <Card title="Status distribution">{d ? <StatusDonut data={d.statusDistribution} /> : <Skeleton className="h-44" />}</Card>
          <Card title="Top customers by issued value" className="xl:col-span-1">
            {d ? d.topCustomers.length ? <HorizontalBars data={d.topCustomers.map((c) => ({ name: c.companyName, value: Number(c.value) }))} valueLabel="Value" /> : <EmptyState title="No issued quotations yet" /> : <Skeleton className="h-40" />}
          </Card>
          <Card title="Top products by quoted value" className="xl:col-span-1">
            {d ? d.topProducts.length ? <HorizontalBars data={d.topProducts.map((p) => ({ name: p.name, value: Number(p.value) }))} valueLabel="Taxable value" /> : <EmptyState title="No issued quotations yet" /> : <Skeleton className="h-40" />}
          </Card>
          <Card title="Quick actions">
            <div className="grid gap-2">
              {can('quotations.create') && <QuickAction href="/quotations/new" icon={<FilePlus2 className="h-4 w-4" />} label="Create a quotation" />}
              <QuickAction href="/quotations?status=DRAFT" icon={<FilePen className="h-4 w-4" />} label="Continue a draft" />
              <QuickAction href="/history" icon={<FileText className="h-4 w-4" />} label="Find a past quotation" />
              {can('customers.manage') && <QuickAction href="/customers/new" icon={<UserPlus className="h-4 w-4" />} label="Add a customer" />}
              {can('products.manage') && <QuickAction href="/products?new=1" icon={<PackagePlus className="h-4 w-4" />} label="Add a product" />}
            </div>
          </Card>
        </div>
      )}

      {canQuote && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <RecentList title="Recently created" rows={d?.recentCreated} when={(r) => formatDateTime(r.createdAt)} />
          <RecentList title="Recently updated" rows={d?.recentUpdated} when={(r) => formatDateTime(r.updatedAt)} />
        </div>
      )}

      {(d?.recentCustomers.length || d?.adminActivity.length) ? (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          {d.recentCustomers.length > 0 && (
            <Card title="Recently added customers" actions={<Link href="/customers" className="text-sm text-secondary hover:underline">All customers</Link>}>
              <ul className="divide-y divide-line">
                {d.recentCustomers.map((c) => (
                  <li key={c.id}>
                    <Link href={`/customers/${c.id}`} className="flex items-center justify-between py-2.5 text-sm hover:text-secondary">
                      <span>
                        <span className="font-medium text-ink">{c.companyName}</span>
                        <span className="ml-2 text-xs text-muted">{[c.customerCode, c.city].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="text-xs text-muted">{formatDate(c.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {d.adminActivity.length > 0 && (
            <Card title="Recent administrative activity" actions={<Link href="/admin/audit" className="text-sm text-secondary hover:underline">Audit logs</Link>}>
              <ul className="divide-y divide-line">
                {d.adminActivity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium text-ink">{humanize(a.action.replace('.', ' '))}</span>
                      <span className="ml-2 truncate text-xs text-muted">{a.actorEmail ?? 'system'}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{formatDateTime(a.occurredAt)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      ) : null}
    </div>
  );
}

function QuickAction({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="fx-btn group flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-medium text-ink hover:border-haze hover:bg-mist/60">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mist text-primary">{icon}</span>
      <span className="flex-1">{label}</span>
      <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function RecentList({ title, rows, when }: { title: string; rows: QuotationListItem[] | undefined; when: (r: QuotationListItem) => string }) {
  return (
    <Card title={title} actions={<Link href="/quotations" className="text-sm text-secondary hover:underline">View all</Link>}>
      {!rows ? (
        <Skeleton className="h-48" />
      ) : rows.length === 0 ? (
        <EmptyState title="No quotations yet" hint="Quotations you create appear here." />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/quotations/${r.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-secondary">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{r.quotationNumber ?? 'Draft'} · {r.customer.companyName}</span>
                  <span className="block truncate text-xs text-muted">{r.subject}</span>
                </span>
                <span className="hidden text-right text-sm font-medium text-ink sm:block">₹{formatMoney(r.grandTotal)}</span>
                <StatusBadge status={r.expired ? 'EXPIRED' : r.status} />
                <span className="hidden w-32 text-right text-xs text-muted md:block">{when(r)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
