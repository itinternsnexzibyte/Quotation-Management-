import { z } from 'zod';
import { attachment, buildCsv, buildXlsx, createTemplateEngine, formatIndianAmount, isoDate, renderPdf, XLSX_MIME, type ApiRegistry, type SheetColumn } from '@nexzi/server-core';
import { prisma, Prisma } from '../db';
import { audit } from '../audit';
import { ownershipFilter } from '../quotations/service';
import { quotationFilters, quotationWhere, toListItem } from '../quotations/routes';
import { todayIst } from '../pricing/resolve';
import { getAllSettings, getSetting, putSetting, SETTINGS, type SettingKey } from '../settings';
import { addDays } from '../quotations/service';

const D0 = new Prisma.Decimal(0);
const money = (v: Prisma.Decimal | null | undefined) => (v ?? D0).toFixed(2);

// ---------------------------------------------------------------- Dashboard

export function registerDashboardRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/dashboard',
    tag: 'Dashboard',
    summary: 'Dashboard figures computed from actual quotation records (scoped to own quotations unless the user may view all)',
    handler: async ({ user }) => {
      const canQuote = user.permissions.has('quotations.create') || user.permissions.has('quotations.view_all');
      const today = todayIst();
      const defaults = await getSetting('quotationDefaults');
      const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
      const trendStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
      const scope = canQuote ? ownershipFilter(user) : { id: '00000000-0000-0000-0000-000000000000' };
      const live = { ...scope, status: 'ISSUED' as const };
      const expiringUntil = new Date(addDays(today.toISOString().slice(0, 10), defaults.expiringWithinDays) + 'T00:00:00Z');

      const [total, thisMonth, byStatus, expiring, expired, value, trendRows, topCustomers, topProducts, recentCreated, recentUpdated] = await Promise.all([
        prisma.quotation.count({ where: scope }),
        prisma.quotation.count({ where: { ...scope, createdAt: { gte: monthStart } } }),
        prisma.quotation.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
        prisma.quotation.count({ where: { ...live, validUntil: { gte: today, lte: expiringUntil } } }),
        prisma.quotation.count({ where: { ...live, validUntil: { lt: today } } }),
        prisma.quotation.aggregate({ where: live, _sum: { grandTotal: true } }),
        prisma.quotation.findMany({ where: { ...scope, createdAt: { gte: trendStart } }, select: { createdAt: true, status: true, grandTotal: true } }),
        prisma.quotation.groupBy({ by: ['customerId'], where: { ...scope, status: { not: 'DRAFT' } }, _count: { _all: true }, _sum: { grandTotal: true }, orderBy: { _count: { customerId: 'desc' } }, take: 6 }),
        prisma.quotationItem.groupBy({ by: ['productId'], where: { quotation: { ...scope, status: { not: 'DRAFT' } } }, _count: { _all: true }, _sum: { taxableAmount: true, quantity: true }, orderBy: { _count: { productId: 'desc' } }, take: 6 }),
        prisma.quotation.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 6, select: listSelectLite }),
        prisma.quotation.findMany({ where: scope, orderBy: { updatedAt: 'desc' }, take: 6, select: listSelectLite }),
      ]);

      const months: { month: string; label: string; created: number; issued: number; value: string }[] = [];
      for (let i = 0; i < 12; i++) {
        const d = new Date(Date.UTC(trendStart.getUTCFullYear(), trendStart.getUTCMonth() + i, 1));
        const key = d.toISOString().slice(0, 7);
        const rows = trendRows.filter((x) => x.createdAt.toISOString().slice(0, 7) === key);
        const issuedRows = rows.filter((x) => x.status !== 'DRAFT');
        months.push({
          month: key,
          label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
          created: rows.length,
          issued: issuedRows.length,
          value: issuedRows.reduce((a, x) => a.add(x.grandTotal), D0).toFixed(2),
        });
      }
      const [customers, products] = await Promise.all([
        prisma.customer.findMany({ where: { id: { in: topCustomers.map((c) => c.customerId) } }, select: { id: true, companyName: true, customerCode: true } }),
        prisma.product.findMany({ where: { id: { in: topProducts.map((p) => p.productId) } }, select: { id: true, name: true, productCode: true, uom: true } }),
      ]);
      const recentCustomers = user.permissions.has('customers.view')
        ? await prisma.customer.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, customerCode: true, companyName: true, city: true, createdAt: true } })
        : [];
      const adminActivity = user.permissions.has('audit.view')
        ? (await prisma.auditLog.findMany({ where: { NOT: { action: { startsWith: 'auth.' } } }, orderBy: { occurredAt: 'desc' }, take: 8, select: { id: true, occurredAt: true, actorEmail: true, action: true, entity: true, entityId: true } })).map((a) => ({ ...a, id: a.id.toString() }))
        : [];
      const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])) as Record<string, number>;
      return {
        scope: user.permissions.has('quotations.view_all') ? 'all' : 'own',
        cards: {
          total,
          thisMonth,
          draft: counts.DRAFT ?? 0,
          issued: counts.ISSUED ?? 0,
          expiringSoon: expiring,
          expired,
          expiringWithinDays: defaults.expiringWithinDays,
          issuedValue: money(value._sum.grandTotal),
        },
        statusDistribution: ['DRAFT', 'ISSUED', 'SUPERSEDED', 'CANCELLED'].map((s) => ({ status: s, count: counts[s] ?? 0 })),
        trend: months,
        topCustomers: topCustomers.map((c) => ({ ...customers.find((x) => x.id === c.customerId)!, count: c._count._all, value: money(c._sum.grandTotal) })),
        topProducts: topProducts.map((p) => ({ ...products.find((x) => x.id === p.productId)!, count: p._count._all, quantity: (p._sum.quantity ?? D0).toString(), value: money(p._sum.taxableAmount) })),
        recentCreated: recentCreated.map((q) => toListItem(q, today)),
        recentUpdated: recentUpdated.map((q) => toListItem(q, today)),
        recentCustomers,
        adminActivity,
      };
    },
  });

  r.add({
    method: 'get',
    path: '/notifications',
    tag: 'Dashboard',
    summary: 'Items needing the signed-in user\'s attention (expiring quotations, old drafts)',
    handler: async ({ user }) => {
      if (!user.permissions.has('quotations.create')) return { items: [] };
      const today = todayIst();
      const defaults = await getSetting('quotationDefaults');
      const until = new Date(addDays(today.toISOString().slice(0, 10), defaults.expiringWithinDays) + 'T00:00:00Z');
      const [expiring, drafts] = await Promise.all([
        prisma.quotation.findMany({ where: { createdById: user.id, status: 'ISSUED', validUntil: { gte: today, lte: until } }, orderBy: { validUntil: 'asc' }, take: 10, select: { id: true, quotationNumber: true, validUntil: true, customer: { select: { companyName: true } } } }),
        prisma.quotation.findMany({ where: { createdById: user.id, status: 'DRAFT', updatedAt: { lt: new Date(Date.now() - 3 * 86_400_000) } }, orderBy: { updatedAt: 'asc' }, take: 10, select: { id: true, subject: true, customer: { select: { companyName: true } } } }),
      ]);
      return {
        items: [
          ...expiring.map((q) => ({ id: `exp-${q.id}`, message: `${q.quotationNumber} for ${q.customer.companyName} expires on ${q.validUntil?.toISOString().slice(0, 10)}`, href: `/quotations/${q.id}` })),
          ...drafts.map((q) => ({ id: `draft-${q.id}`, message: `Draft "${q.subject}" for ${q.customer.companyName} has not been issued`, href: `/quotations/${q.id}/edit` })),
        ],
      };
    },
  });

  r.add({
    method: 'get',
    path: '/search',
    tag: 'Dashboard',
    summary: 'Global search across quotations, customers and products the user may see',
    query: z.object({ q: z.string().trim().min(2).max(100) }),
    handler: async ({ user, query }) => {
      const s = query.q;
      const canQuote = user.permissions.has('quotations.create') || user.permissions.has('quotations.view_all');
      const [quotations, customers, products] = await Promise.all([
        canQuote ? prisma.quotation.findMany({ where: quotationWhere({ search: s }, ownershipFilter(user)), orderBy: { createdAt: 'desc' }, take: 6, select: listSelectLite }) : [],
        user.permissions.has('customers.view')
          ? prisma.customer.findMany({ where: { OR: [{ companyName: { contains: s, mode: 'insensitive' } }, { customerCode: { contains: s, mode: 'insensitive' } }, { gstin: { contains: s, mode: 'insensitive' } }] }, take: 5, select: { id: true, customerCode: true, companyName: true, city: true, status: true } })
          : [],
        user.permissions.has('products.view')
          ? prisma.product.findMany({ where: { OR: [{ name: { contains: s, mode: 'insensitive' } }, { productCode: { contains: s, mode: 'insensitive' } }] }, take: 5, select: { id: true, productCode: true, name: true, status: true } })
          : [],
      ]);
      return { quotations: quotations.map((q) => toListItem(q)), customers, products };
    },
  });
}

const listSelectLite = {
  id: true,
  quotationNumber: true,
  status: true,
  subject: true,
  quotationDate: true,
  validUntil: true,
  grandTotal: true,
  revisionNo: true,
  revisionOfId: true,
  createdAt: true,
  updatedAt: true,
  issuedAt: true,
  customer: { select: { id: true, customerCode: true, companyName: true } },
  template: { select: { id: true, code: true, name: true } },
  sender: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.QuotationSelect;

// ---------------------------------------------------------------- Reports

const REGISTER_COLUMNS: SheetColumn[] = [
  { header: 'Quotation No.', key: 'quotationNumber', width: 22 },
  { header: 'Date', key: 'quotationDate', width: 12 },
  { header: 'Status', key: 'status', width: 12 },
  { header: 'Customer ID', key: 'customerCode', width: 12 },
  { header: 'Customer', key: 'customer', width: 34 },
  { header: 'Subject', key: 'subject', width: 40 },
  { header: 'Template', key: 'template', width: 12 },
  { header: 'Lines', key: 'lineCount', width: 7 },
  { header: 'Grand total', key: 'grandTotal', width: 16, numFmt: '#,##0.00' },
  { header: 'Valid until', key: 'validUntil', width: 12 },
  { header: 'Created by', key: 'createdBy', width: 20 },
];

const reportQuery = z.object({
  ...quotationFilters,
  search: z.string().trim().max(100).optional(),
  includeDrafts: z.enum(['true', 'false']).default('false'),
  format: z.enum(['json', 'xlsx', 'csv', 'pdf']).default('json'),
});

function reportPdfHtml(title: string, subtitle: string, rows: Record<string, unknown>[], total: string) {
  const hb = createTemplateEngine();
  const esc = hb.escapeExpression;
  const body = rows
    .map(
      (r) =>
        `<tr><td>${esc(String(r.quotationNumber ?? 'Draft'))}</td><td>${esc(String(r.quotationDate))}</td><td>${esc(String(r.status))}</td><td>${esc(String(r.customer))}</td><td>${esc(String(r.subject))}</td><td class="n">${formatIndianAmount(String(r.grandTotal))}</td><td>${esc(String(r.createdBy))}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
body{font-family:'DejaVu Sans',Arial,sans-serif;font-size:9px;color:#111827}h1{font-size:15px;margin:0}p{color:#555;margin:2px 0 10px}
table{width:100%;border-collapse:collapse}th{background:#1e1b4b;color:#fff;text-align:left;padding:4px}td{border-bottom:1px solid #e5e7eb;padding:4px}.n{text-align:right}thead{display:table-header-group}tr{page-break-inside:avoid}
tfoot td{font-weight:700;border-top:2px solid #1e1b4b}</style></head><body><h1>${esc(title)}</h1><p>${esc(subtitle)}</p>
<table><thead><tr><th>Quotation No.</th><th>Date</th><th>Status</th><th>Customer</th><th>Subject</th><th class="n">Grand total</th><th>Created by</th></tr></thead><tbody>${body}</tbody>
<tfoot><tr><td colspan="5">Total of issued quotations (${rows.filter((r) => r.status === 'ISSUED').length})</td><td class="n">${formatIndianAmount(total)}</td><td></td></tr></tfoot></table></body></html>`;
}

export function registerReportRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/reports/register',
    tag: 'Reports',
    summary: 'Quotation history register / date-wise register / customer-wise history, as JSON, XLSX, CSV or PDF',
    permission: 'reports.view',
    query: reportQuery,
    produces: 'xlsx',
    handler: async ({ res, query, user, ip }) => {
      const where = quotationWhere(query, { ...ownershipFilter(user), ...(query.includeDrafts === 'true' || query.status === 'DRAFT' ? {} : { status: { not: 'DRAFT' } }) });
      const rows = await prisma.quotation.findMany({ where, orderBy: [{ quotationDate: 'asc' }, { createdAt: 'asc' }], take: 5000, select: listSelectLite });
      const items = rows.map((q) => toListItem(q));
      const flat = items.map((q) => ({
        quotationNumber: q.quotationNumber ?? 'Draft',
        quotationDate: q.quotationDate,
        status: q.expired ? 'EXPIRED' : q.status,
        customerCode: q.customer.customerCode,
        customer: q.customer.companyName,
        subject: q.subject,
        template: q.template.name,
        lineCount: q.lineCount,
        grandTotal: Number(q.grandTotal),
        validUntil: q.validUntil ?? '',
        createdBy: q.createdBy.name,
      }));
      const issuedTotal = items.filter((q) => q.status === 'ISSUED').reduce((a, q) => a.add(q.grandTotal), D0).toFixed(2);
      const byStatus = items.reduce<Record<string, number>>((a, q) => ({ ...a, [q.status]: (a[q.status] ?? 0) + 1 }), {});
      if (query.format === 'json') return { items, summary: { count: items.length, issuedTotal, byStatus }, truncated: rows.length === 5000 };
      await audit.write({ actorId: user.id, action: 'report.exported', entity: 'report', entityId: 'register', metadata: { format: query.format, count: items.length }, ip });
      const stamp = todayIst().toISOString().slice(0, 10);
      if (query.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', attachment(`quotation-register-${stamp}.csv`));
        res.end(buildCsv(REGISTER_COLUMNS, flat));
        return;
      }
      if (query.format === 'xlsx') {
        res.setHeader('Content-Type', XLSX_MIME);
        res.setHeader('Content-Disposition', attachment(`quotation-register-${stamp}.xlsx`));
        res.end(await buildXlsx([{ name: 'Register', columns: REGISTER_COLUMNS, rows: flat }]));
        return;
      }
      const range = query.from || query.to ? `${query.from?.toISOString().slice(0, 10) ?? '…'} to ${query.to?.toISOString().slice(0, 10) ?? '…'}` : 'All dates';
      const pdf = await renderPdf(reportPdfHtml('Quotation register', `${range} · ${items.length} quotations · generated ${stamp}`, flat, issuedTotal), { landscape: true, footerText: 'Quotation register' });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', attachment(`quotation-register-${stamp}.pdf`));
      res.end(pdf);
    },
  });

  r.add({
    method: 'get',
    path: '/reports/customers',
    tag: 'Reports',
    summary: 'Customer-wise quotation summary',
    permission: 'reports.view',
    query: z.object({ from: isoDate.optional(), to: isoDate.optional() }),
    handler: async ({ query, user }) => {
      const where: Prisma.QuotationWhereInput = { ...ownershipFilter(user), status: { not: 'DRAFT' }, ...(query.from || query.to ? { quotationDate: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}) };
      const groups = await prisma.quotation.groupBy({ by: ['customerId', 'status'], where, _count: { _all: true }, _sum: { grandTotal: true } });
      const customers = await prisma.customer.findMany({ where: { id: { in: [...new Set(groups.map((g) => g.customerId))] } }, select: { id: true, customerCode: true, companyName: true } });
      return customers
        .map((c) => {
          const mine = groups.filter((g) => g.customerId === c.id);
          const issued = mine.filter((g) => g.status === 'ISSUED');
          return {
            ...c,
            total: mine.reduce((a, g) => a + g._count._all, 0),
            issued: issued.reduce((a, g) => a + g._count._all, 0),
            superseded: mine.filter((g) => g.status === 'SUPERSEDED').reduce((a, g) => a + g._count._all, 0),
            cancelled: mine.filter((g) => g.status === 'CANCELLED').reduce((a, g) => a + g._count._all, 0),
            issuedValue: issued.reduce((a, g) => a.add(g._sum.grandTotal ?? D0), D0).toFixed(2),
          };
        })
        .sort((a, b) => b.total - a.total);
    },
  });

  r.add({
    method: 'get',
    path: '/reports/products',
    tag: 'Reports',
    summary: 'Product-wise details and value summary (enabled only when the client requests it)',
    permission: 'reports.view',
    query: z.object({ from: isoDate.optional(), to: isoDate.optional() }),
    handler: async ({ query, user }) => {
      const cfg = await getSetting('reports');
      if (!cfg.productSummaryEnabled) return { enabled: false, rows: [] };
      const where: Prisma.QuotationItemWhereInput = {
        quotation: { ...ownershipFilter(user), status: 'ISSUED', ...(query.from || query.to ? { quotationDate: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}) },
      };
      const groups = await prisma.quotationItem.groupBy({ by: ['productId'], where, _count: { _all: true }, _sum: { quantity: true, taxableAmount: true, lineTotal: true } });
      const products = await prisma.product.findMany({ where: { id: { in: groups.map((g) => g.productId) } }, select: { id: true, productCode: true, name: true, uom: true, packageSize: true } });
      return {
        enabled: true,
        rows: groups
          .map((g) => {
            const p = products.find((x) => x.id === g.productId)!;
            return { ...p, packageSize: p.packageSize.toString(), lines: g._count._all, quantity: (g._sum.quantity ?? D0).toString(), taxableValue: money(g._sum.taxableAmount), totalValue: money(g._sum.lineTotal) };
          })
          .sort((a, b) => Number(b.totalValue) - Number(a.totalValue)),
      };
    },
  });
}

// ---------------------------------------------------------------- Settings

export function registerSettingsRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/settings',
    tag: 'Settings',
    summary: 'Company, numbering, quotation defaults and report settings',
    permission: 'settings.manage',
    handler: async () => getAllSettings(),
  });
  r.add({
    method: 'get',
    path: '/settings/public',
    tag: 'Settings',
    summary: 'Settings every signed-in user needs (no secrets, no prices)',
    handler: async () => {
      const [numbering, defaults, reports, company] = await Promise.all([getSetting('numbering'), getSetting('quotationDefaults'), getSetting('reports'), getSetting('company')]);
      return { companyName: company.name, numberingConfirmed: numbering.confirmed, priceValidityDays: defaults.priceValidityDays, productSummaryEnabled: reports.productSummaryEnabled };
    },
  });
  r.add({
    method: 'put',
    path: '/settings/:key',
    tag: 'Settings',
    summary: 'Update one settings group (validated and audited)',
    permission: 'settings.manage',
    params: z.object({ key: z.enum(Object.keys(SETTINGS) as [SettingKey, ...SettingKey[]]) }),
    body: z.record(z.string(), z.unknown()),
    handler: async ({ params, body, user, ip }) => putSetting(params.key, body, user.id, ip),
  });
  r.add({
    method: 'post',
    path: '/settings/numbering/preview',
    tag: 'Settings',
    summary: 'Show the number a pattern would produce (no sequence is consumed)',
    permission: 'settings.manage',
    body: z.object({ pattern: z.string().max(120), sequencePadding: z.number().int().min(1).max(8), companyCode: z.string().max(20), engineerCode: z.string().max(12).default('ENG01') }),
    handler: async ({ body }) => {
      const { formatNumber } = await import('../numbering');
      const cfg = { ...(await getSetting('numbering')), ...body };
      return { example: formatNumber(cfg, body.engineerCode, new Date(), 1), next: formatNumber(cfg, body.engineerCode, new Date(), 2) };
    },
  });
}
