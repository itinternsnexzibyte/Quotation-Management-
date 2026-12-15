import { z } from 'zod';
import { idParam, isoDate, listQuery, skipTake, toPage, toIsoDate, type ApiRegistry } from '@nexzi/server-core';
import { prisma, Prisma } from '../db';
import {
  assertNotPhone,
  canViewAll,
  cancelQuotation,
  createDraft,
  deleteDraft,
  documentHtml,
  getPdf,
  issueQuotation,
  loadVisibleQuotation,
  ownershipFilter,
  previewQuotation,
  quotationInput,
  reviseQuotation,
  updateDraft,
} from './service';
import { applicableRules, currentPrices, todayIst, toRuleParams } from '../pricing/resolve';

const listSelect = {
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

type ListRow = Prisma.QuotationGetPayload<{ select: typeof listSelect }>;

export function toListItem(q: ListRow, today = todayIst()) {
  const expired = q.status === 'ISSUED' && q.validUntil !== null && q.validUntil < today;
  return {
    id: q.id,
    quotationNumber: q.quotationNumber,
    status: q.status,
    expired,
    subject: q.subject,
    quotationDate: toIsoDate(q.quotationDate),
    validUntil: toIsoDate(q.validUntil),
    grandTotal: q.grandTotal.toFixed(2),
    revisionNo: q.revisionNo,
    isRevision: Boolean(q.revisionOfId),
    lineCount: q._count.items,
    customer: q.customer,
    template: q.template,
    createdBy: q.sender,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    issuedAt: q.issuedAt,
  };
}

export const quotationFilters = {
  status: z.enum(['DRAFT', 'ISSUED', 'SUPERSEDED', 'CANCELLED', 'EXPIRED']).optional(),
  customerId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  createdById: z.string().uuid().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
};

type FilterInput = { search?: string; status?: string; customerId?: string; productId?: string; templateId?: string; createdById?: string; from?: Date; to?: Date };

export function quotationWhere(q: FilterInput, scope: Prisma.QuotationWhereInput): Prisma.QuotationWhereInput {
  const today = todayIst();
  const and: Prisma.QuotationWhereInput[] = [scope];
  if (q.status === 'EXPIRED') and.push({ status: 'ISSUED', validUntil: { lt: today } });
  else if (q.status) and.push({ status: q.status as 'DRAFT' });
  if (q.customerId) and.push({ customerId: q.customerId });
  if (q.templateId) and.push({ templateId: q.templateId });
  if (q.createdById) and.push({ createdById: q.createdById });
  if (q.productId) and.push({ items: { some: { productId: q.productId } } });
  if (q.from || q.to) and.push({ quotationDate: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } });
  if (q.search) {
    const s = q.search;
    and.push({
      OR: [
        { quotationNumber: { contains: s, mode: 'insensitive' } },
        { subject: { contains: s, mode: 'insensitive' } },
        { reference: { contains: s, mode: 'insensitive' } },
        { customer: { companyName: { contains: s, mode: 'insensitive' } } },
        { customer: { customerCode: { contains: s, mode: 'insensitive' } } },
        { items: { some: { OR: [{ productName: { contains: s, mode: 'insensitive' } }, { productCode: { contains: s, mode: 'insensitive' } }] } } },
      ],
    });
  }
  return { AND: and };
}

function detail(q: Awaited<ReturnType<typeof loadDetail>>) {
  return {
    ...q,
    quotationDate: toIsoDate(q.quotationDate),
    validUntil: toIsoDate(q.validUntil),
    expired: q.status === 'ISSUED' && q.validUntil !== null && q.validUntil < todayIst(),
    subtotal: q.subtotal.toFixed(2),
    discountTotal: q.discountTotal.toFixed(2),
    taxableTotal: q.taxableTotal.toFixed(2),
    gstTotal: q.gstTotal.toFixed(2),
    freightTotal: q.freightTotal.toFixed(2),
    roundOff: q.roundOff.toFixed(2),
    grandTotal: q.grandTotal.toFixed(2),
    renderSnapshot: undefined,
    pdfKey: undefined,
    hasPdf: Boolean(q.pdfKey),
    items: q.items.map((i) => ({
      ...i,
      packageSize: i.packageSize.toString(),
      moq: i.moq.toString(),
      quantity: i.quantity.toString(),
      listPrice: i.listPrice.toFixed(2),
      unitPrice: i.unitPrice.toFixed(2),
      discountPercent: i.discountPercent.toFixed(2),
      discountAmount: i.discountAmount.toFixed(2),
      landingPrice: i.landingPrice.toFixed(2),
      taxableAmount: i.taxableAmount.toFixed(2),
      gstRate: i.gstRate.toFixed(2),
      gstAmount: i.gstAmount.toFixed(2),
      freightAmount: i.freightAmount.toFixed(2),
      lineTotal: i.lineTotal.toFixed(2),
      ruleSnapshot: undefined,
    })),
  };
}

async function loadDetail(id: string) {
  const q = await loadDetailRow(id);
  const ids = [q.createdById, q.issuedById, q.cancelledById].filter((x): x is string => Boolean(x));
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const who = (uid: string | null) => users.find((u) => u.id === uid) ?? null;
  return { ...q, revisedBy: q.revisedBy[0] ?? null, createdBy: who(q.createdById), issuedBy: who(q.issuedById), cancelledBy: who(q.cancelledById) };
}

function loadDetailRow(id: string) {
  return prisma.quotation.findUniqueOrThrow({
    where: { id },
    include: {
      items: { orderBy: { lineNo: 'asc' } },
      customer: { select: { id: true, customerCode: true, companyName: true, status: true } },
      contact: { select: { id: true, name: true, designation: true, phone: true, email: true } },
      template: { select: { id: true, code: true, name: true } },
      templateVersion: { select: { id: true, version: true, clientApproved: true } },
      sender: { select: { id: true, name: true, email: true } },
      revisionOf: { select: { id: true, quotationNumber: true, status: true } },
      revisedBy: { select: { id: true, quotationNumber: true, status: true } },
    },
  });
}

export function registerQuotationRoutes(r: ApiRegistry) {
  r.add({
    method: 'post',
    path: '/quotations/preview',
    tag: 'Quotations',
    summary: 'Server-side calculation preview (and optionally the rendered document) without saving',
    description: 'Client-sent totals are never used. Prices or discounts that differ from approved values are rejected unless the user may override them.',
    permission: 'quotations.create',
    body: quotationInput.extend({ includeDocument: z.boolean().default(false) }),
    handler: async ({ req, user, body, ip }) => {
      assertNotPhone(req);
      const { includeDocument, ...input } = body;
      return previewQuotation(user, input, ip, includeDocument);
    },
  });

  r.add({
    method: 'post',
    path: '/quotations',
    tag: 'Quotations',
    summary: 'Save a new draft quotation (idempotent with clientRequestId)',
    permission: 'quotations.create',
    body: quotationInput,
    handler: async ({ req, res, user, body, ip }) => {
      assertNotPhone(req);
      const { quotation, replayed } = await createDraft(user, body, ip);
      // 201 for a new draft, 200 when the same clientRequestId is replayed.
      res.status(replayed ? 200 : 201);
      return detail(await loadDetail(quotation.id));
    },
  });

  r.add({
    method: 'put',
    path: '/quotations/:id',
    tag: 'Quotations',
    summary: 'Update a draft quotation',
    permission: 'quotations.create',
    params: idParam,
    body: quotationInput,
    handler: async ({ req, user, params, body, ip }) => {
      assertNotPhone(req);
      await updateDraft(user, params.id, body, ip);
      return detail(await loadDetail(params.id));
    },
  });

  r.add({
    method: 'delete',
    path: '/quotations/:id',
    tag: 'Quotations',
    summary: 'Discard a draft quotation (issued quotations are never deleted)',
    permission: 'quotations.create',
    params: idParam,
    handler: async ({ user, params, ip }) => {
      await deleteDraft(user, params.id, ip);
      return undefined;
    },
  });

  r.add({
    method: 'post',
    path: '/quotations/:id/issue',
    tag: 'Quotations',
    summary: 'Issue a draft: re-price on the server, assign the number, freeze the snapshot and generate the PDF',
    permission: 'quotations.create',
    params: idParam,
    handler: async ({ req, user, params, ip }) => {
      assertNotPhone(req);
      const { quotation, pdfError } = await issueQuotation(user, params.id, ip);
      return { ...detail(await loadDetail(quotation.id)), pdfError };
    },
  });

  r.add({
    method: 'post',
    path: '/quotations/:id/revise',
    tag: 'Quotations',
    summary: 'Create a revision (a new draft); the original stays unchanged until the revision is issued',
    permission: 'quotations.create',
    params: idParam,
    handler: async ({ req, user, params, ip }) => {
      assertNotPhone(req);
      const { quotation } = await reviseQuotation(user, params.id, ip);
      return detail(await loadDetail(quotation.id));
    },
  });

  r.add({
    method: 'put',
    path: '/quotations/:id/status',
    tag: 'Quotations',
    summary: 'Change status. Supported: CANCELLED (reason required). Other statuses await client confirmation.',
    permission: 'quotations.cancel',
    params: idParam,
    body: z.object({ status: z.literal('CANCELLED'), reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(500) }),
    handler: async ({ user, params, body, ip }) => {
      await cancelQuotation(user, params.id, body.reason, ip);
      return detail(await loadDetail(params.id));
    },
  });

  r.add({
    method: 'get',
    path: '/quotations',
    tag: 'Quotations',
    summary: 'Quotation register: search by number, customer or product; filter by date, status, template',
    permission: ['quotations.create', 'quotations.view_all'],
    query: listQuery(['createdAt', 'quotationDate', 'quotationNumber', 'grandTotal', 'updatedAt'], 'createdAt', quotationFilters),
    handler: async ({ query, user }) => {
      const where = quotationWhere(query, ownershipFilter(user));
      const [items, total] = await Promise.all([
        prisma.quotation.findMany({ where, select: listSelect, orderBy: [{ [query.sortBy]: query.sortDir }, { id: 'asc' }], ...skipTake(query.page, query.pageSize) }),
        prisma.quotation.count({ where }),
      ]);
      return toPage(items.map((q) => toListItem(q)), total, query.page, query.pageSize);
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/:id',
    tag: 'Quotations',
    summary: 'Quotation details with its line snapshot and revision links',
    permission: ['quotations.create', 'quotations.view_all'],
    params: idParam,
    handler: async ({ user, params }) => {
      await loadVisibleQuotation(params.id, user);
      return detail(await loadDetail(params.id));
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/:id/history',
    tag: 'Quotations',
    summary: 'Every quotation in the same revision chain',
    permission: ['quotations.create', 'quotations.view_all'],
    params: idParam,
    handler: async ({ user, params }) => {
      const q = await loadVisibleQuotation(params.id, user);
      const rows = await prisma.quotation.findMany({ where: { rootId: q.rootId ?? q.id, ...ownershipFilter(user) }, select: listSelect, orderBy: { revisionNo: 'asc' } });
      return rows.map((x) => toListItem(x));
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/:id/preview',
    tag: 'Output',
    summary: 'Rendered quotation document (HTML) — identical to the PDF',
    permission: ['quotations.create', 'quotations.view_all'],
    params: idParam,
    handler: async ({ res, user, params, ip }) => {
      const html = await documentHtml(user, params.id, ip);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      // The document is shown in a sandboxed frame; it never needs scripts or remote content.
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'");
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.send(html);
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/:id/pdf',
    tag: 'Output',
    summary: 'Download the issued quotation PDF (regenerated from the frozen snapshot if missing)',
    permission: ['quotations.create', 'quotations.view_all'],
    params: idParam,
    query: z.object({ inline: z.enum(['true', 'false']).optional() }),
    produces: 'pdf',
    handler: async ({ res, user, params, query, ip }) => {
      const { pdf, filename } = await getPdf(user, params.id, ip);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${query.inline === 'true' ? 'inline' : 'attachment'}; filename="${filename}"`);
      res.setHeader('Content-Length', String(pdf.length));
      res.end(pdf);
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/catalog/options',
    tag: 'Quotations',
    summary: 'What the quotation form needs: active customers, templates and products with today\'s approved price only',
    description: 'Returns only the current approved price per product — never price history, other versions or rule internals.',
    permission: 'quotations.create',
    query: z.object({ templateId: z.string().uuid().optional() }),
    handler: async ({ req, user, query }) => {
      assertNotPhone(req);
      return catalogOptions(user.permissions.has('quotations.override_price'), query.templateId);
    },
  });

  r.add({
    method: 'get',
    path: '/quotations/meta/permissions',
    tag: 'Quotations',
    summary: 'What the signed-in user may edit on a quotation',
    permission: ['quotations.create', 'quotations.view_all'],
    handler: async ({ user }) => ({
      canOverridePrice: user.permissions.has('quotations.override_price'),
      canEditTerms: user.permissions.has('quotations.edit_terms'),
      canCancel: user.permissions.has('quotations.cancel'),
      canViewAll: canViewAll(user),
    }),
  });
}

async function catalogOptions(canOverride: boolean, templateId?: string) {
  const at = todayIst();
  const [templates, products] = await Promise.all([
    prisma.quotationTemplate.findMany({ where: { active: true }, include: { versions: { where: { status: 'PUBLISHED' }, select: { id: true, version: true, clientApproved: true } } }, orderBy: { name: 'asc' } }),
    prisma.product.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
  ]);
  const ids = products.map((p) => p.id);
  const prices = await currentPrices(prisma, ids, at);
  const tid = templateId ?? templates[0]?.id;
  const rules = tid ? await applicableRules(prisma, ids, tid, at) : new Map();
  return {
    templates: templates.map((t) => ({ id: t.id, code: t.code, name: t.name, published: t.versions[0] ?? null })),
    products: products.map((p) => {
      const price = prices.get(p.id);
      const rule = rules.get(p.id);
      const params = rule ? toRuleParams(rule) : null;
      return {
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        description: p.description,
        packageSize: p.packageSize.toString(),
        uom: p.uom,
        moq: p.moq.toString(),
        price: price ? { listPrice: price.listPrice.toFixed(2), unitPrice: price.unitPrice.toFixed(2), discountPercent: price.discountPercent.toFixed(2) } : null,
        rule: params
          ? {
              name: params.name,
              gstRate: params.gstMode === 'NOT_APPLICABLE' ? '0.00' : Number(params.gstRate).toFixed(2),
              discountAllowed: params.discountMode !== 'NONE',
              // The limit is only relevant (and only shown) to users who may change discounts.
              maxDiscountPercent: canOverride ? params.maxDiscountPercent : null,
            }
          : null,
        quotable: Boolean(price && rule),
      };
    }),
  };
}

