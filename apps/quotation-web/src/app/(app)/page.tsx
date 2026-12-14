'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CalendarClock, FilePen, FilePlus2, FileCheck2, FileText, IndianRupee, Layers, PackagePlus, Sparkles, UserPlus } from 'lucide-react';
import { Alert, ButtonLink, Card, CountUp, EmptyState, ErrorState, Skeleton, StatCard, StatusBadge, errorMessage, formatDate, formatDateTime, formatMoney, get, humanize, useAuth } from '@nexzi/ui';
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

const item = { hidden: { opacity: 0, y: 14, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1 } };

export default function DashboardPage() {
  const { user, can, canAny } = useAuth();
  const canQuote = canAny('quotations.create', 'quotations.view_all');
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => get<Dashboard>('/dashboard') });
  const d = q.data;
  const firstName = user?.name?.split(' ')[0] ?? '';

  return (
    <div className="space-y-7">
      {/* Velvet Burgundy Atelier Hero Banner */}
      <section className="fx-enter relative overflow-hidden rounded-tl-3xl rounded-br-3xl rounded-tr-xl rounded-bl-xl border border-accent/40 bg-gradient-to-br from-[#240712] via-[#540d23] to-[#320817] p-6 text-[#fffaf5] shadow-[0_26px_54px_-24px_rgb(33_7_16/0.75)] sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/15 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-secondary/35 blur-3xl" aria-hidden />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/45 bg-white/[0.08] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-accent">
              <Sparkles className="h-3 w-3" aria-hidden />
              {d?.scope === 'own' ? 'Personal Quotation Atelier' : 'Executive Quotation Atelier'}
            </span>
            <h1 className="font-display mt-3 text-3xl font-semibold tracking-[-0.02em] text-[#fffaf5] sm:text-4xl">
              Welcome back{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-haze">
              {d?.scope === 'own'
                ? 'Live performance, pricing snapshots, and status overview for the quotations you created.'
                : 'Live performance, pricing snapshots, and status overview across all controlled quotations.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {can('quotations.create') && (
              <ButtonLink href="/quotations/new" icon={<FilePlus2 className="h-4 w-4" />}>
                Create quotation
              </ButtonLink>
            )}
            <ButtonLink href="/quotations" variant="secondary" icon={<FileText className="h-4 w-4" />}>
              Browse registry
            </ButtonLink>
          </div>
        </div>
      </section>

      {can('settings.manage') && user && user.numberingConfirmed === false && (
        <Alert tone="warning" title="Quotation number format awaits client confirmation">
          Numbers are issued with the provisional pattern configured in <Link className="font-semibold underline" href="/settings">Settings → Numbering</Link>. Confirm it there once the client approves the format.
        </Alert>
      )}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}

      {canQuote && (
        <motion.div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" initial="hidden" animate="show" transition={{ staggerChildren: 0.06 }}>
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
              {d ? <StatCard label={c.label} value={<CountUp value={c.value} />} icon={c.icon} href={c.href} hint={c.hint} tone={c.tone} /> : <Skeleton className="h-[112px]" />}
            </motion.div>
          ))}
        </motion.div>
      )}

      {canQuote && (
        <div className="grid gap-6 xl:grid-cols-3">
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
            <div className="grid gap-2.5">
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
        <div className="grid gap-6 xl:grid-cols-2">
          <RecentList title="Recently created" rows={d?.recentCreated} when={(r) => formatDateTime(r.createdAt)} />
          <RecentList title="Recently updated" rows={d?.recentUpdated} when={(r) => formatDateTime(r.updatedAt)} />
        </div>
      )}

      {(d?.recentCustomers.length || d?.adminActivity.length) ? (
        <div className="grid gap-6 xl:grid-cols-2">
          {d.recentCustomers.length > 0 && (
            <Card title="Recently added customers" actions={<Link href="/customers" className="text-xs font-semibold uppercase tracking-wider text-cobalt hover:text-primary hover:underline">All customers</Link>}>
              <ul className="divide-y divide-line">
                {d.recentCustomers.map((c) => (
                  <li key={c.id}>
                    <Link href={`/customers/${c.id}`} className="group flex items-center justify-between py-2.5 text-sm transition-colors hover:text-primary">
                      <span>
                        <span className="font-semibold text-ink group-hover:text-primary">{c.companyName}</span>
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
            <Card title="Recent administrative activity" actions={<Link href="/admin/audit" className="text-xs font-semibold uppercase tracking-wider text-cobalt hover:text-primary hover:underline">Audit logs</Link>}>
              <ul className="divide-y divide-line">
                {d.adminActivity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-semibold text-ink">{humanize(a.action.replace('.', ' '))}</span>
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
    <Link
      href={href}
      className="fx-btn group flex items-center gap-3 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border border-line bg-surface/40 px-3.5 py-2.5 text-sm font-semibold text-ink hover:border-primary/45 hover:bg-mist/85 hover:text-primary"
    >
      <span className="flex h-8.5 w-8.5 items-center justify-center rounded-tl-lg rounded-br-lg rounded-tr-sm rounded-bl-sm bg-gradient-to-br from-mist to-accent-bg text-primary ring-1 ring-accent/35 transition-colors group-hover:from-primary group-hover:to-cobalt group-hover:text-[#fffaf5]">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <ArrowRight className="h-4 w-4 text-accent-ink transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

function RecentList({ title, rows, when }: { title: string; rows: QuotationListItem[] | undefined; when: (r: QuotationListItem) => string }) {
  return (
    <Card title={title} actions={<Link href="/quotations" className="text-xs font-semibold uppercase tracking-wider text-cobalt hover:text-primary hover:underline">View all</Link>}>
      {!rows ? (
        <Skeleton className="h-48" />
      ) : rows.length === 0 ? (
        <EmptyState title="No quotations yet" hint="Quotations you create appear here." />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/quotations/${r.id}`} className="group flex items-center gap-3 py-3 text-sm transition-colors hover:text-primary">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink group-hover:text-primary">{r.quotationNumber ?? 'Draft'} · {r.customer.companyName}</span>
                  <span className="block truncate text-xs text-muted">{r.subject}</span>
                </span>
                <span className="font-mono-num hidden text-right text-sm font-semibold text-primary sm:block">₹{formatMoney(r.grandTotal)}</span>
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
