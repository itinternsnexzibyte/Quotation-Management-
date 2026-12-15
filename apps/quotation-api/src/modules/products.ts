import { z } from 'zod';
import { AppError, DECIMAL_RE, dec, diff, idParam, isoDate, listQuery, notFound, skipTake, toIsoDate, toPage, type ApiRegistry } from '@nexzi/server-core';
import { prisma, Prisma } from '../db';
import { audit } from '../audit';
import { assertNotPhone } from '../quotations/service';
import { applicableRules, currentPrices, todayIst } from '../pricing/resolve';

const qtyString = (label: string) =>
  z
    .string()
    .trim()
    .regex(DECIMAL_RE, `${label} must be a number.`)
    .refine((v) => dec(v).gt(0), `${label} must be greater than zero.`)
    .refine((v) => (v.split('.')[1]?.length ?? 0) <= 3, `${label} allows at most 3 decimal places.`);

const moneyString = (label: string) =>
  z
    .string()
    .trim()
    .regex(DECIMAL_RE, `${label} must be a number.`)
    .refine((v) => dec(v).gte(0), `${label} cannot be negative.`)
    .refine((v) => (v.split('.')[1]?.length ?? 0) <= 2, `${label} allows at most 2 decimal places.`);

const percentString = (label: string) =>
  z
    .string()
    .trim()
    .regex(DECIMAL_RE, `${label} must be a number.`)
    .refine((v) => dec(v).gte(0) && dec(v).lte(100), `${label} must be between 0 and 100.`);

const productBody = z.object({
  productCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Enter the product code.')
    .max(40)
    .regex(/^[A-Z0-9][A-Z0-9._/-]*$/, 'Use letters, digits and . _ / - only.'),
  name: z.string().trim().min(2, 'Enter the product name.').max(200),
  description: z.string().trim().min(2, 'Enter the approved description.').max(4000),
  packageSize: qtyString('Package size'),
  uom: z.enum(['LITRE', 'KG']),
  moq: qtyString('MOQ'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

const priceBody = z.object({
  listPrice: moneyString('List price'),
  unitPrice: moneyString('Unit price'),
  discountPercent: percentString('Discount').default('0'),
  effectiveFrom: isoDate,
  note: z.string().trim().max(500).nullish(),
});

function priceState(p: { effectiveFrom: Date; effectiveTo: Date | null; retiredAt: Date | null }, today: Date) {
  if (p.retiredAt) return 'RETIRED';
  if (p.effectiveFrom > today) return 'SCHEDULED';
  if (p.effectiveTo && p.effectiveTo <= today) return 'EXPIRED';
  return 'CURRENT';
}

const priceOut = (p: Prisma.ProductPriceGetPayload<object>, today: Date) => ({
  id: p.id,
  version: p.version,
  listPrice: p.listPrice.toFixed(2),
  unitPrice: p.unitPrice.toFixed(2),
  discountPercent: p.discountPercent.toFixed(2),
  effectiveFrom: toIsoDate(p.effectiveFrom),
  effectiveTo: toIsoDate(p.effectiveTo),
  retiredAt: p.retiredAt,
  note: p.note,
  createdAt: p.createdAt,
  createdById: p.createdById,
  state: priceState(p, today),
});

const productOut = (p: Prisma.ProductGetPayload<object>) => ({ ...p, packageSize: p.packageSize.toString(), moq: p.moq.toString() });

export function registerProductRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/products',
    tag: 'Products',
    summary: 'Product catalogue. Prices are included only for users who may view the price master.',
    permission: ['products.view', 'pricing.view'],
    query: listQuery(['name', 'productCode', 'createdAt', 'updatedAt'], 'name', { status: z.enum(['ACTIVE', 'INACTIVE']).optional(), uom: z.enum(['LITRE', 'KG']).optional() }),
    handler: async ({ query, user }) => {
      const where: Prisma.ProductWhereInput = {
        ...(query.status ? { status: query.status } : {}),
        ...(query.uom ? { uom: query.uom } : {}),
        ...(query.search
          ? { OR: [{ name: { contains: query.search, mode: 'insensitive' } }, { productCode: { contains: query.search, mode: 'insensitive' } }, { description: { contains: query.search, mode: 'insensitive' } }] }
          : {}),
      };
      const [items, total] = await Promise.all([prisma.product.findMany({ where, orderBy: { [query.sortBy]: query.sortDir }, ...skipTake(query.page, query.pageSize) }), prisma.product.count({ where })]);
      const showPrices = user.permissions.has('pricing.view');
      const today = todayIst();
      const prices = showPrices ? await currentPrices(prisma, items.map((p) => p.id), today) : new Map();
      return toPage(
        items.map((p) => ({ ...productOut(p), currentPrice: showPrices ? (prices.get(p.id) ? priceOut(prices.get(p.id)!, today) : null) : undefined })),
        total,
        query.page,
        query.pageSize,
      );
    },
  });

  r.add({
    method: 'post',
    path: '/products',
    tag: 'Products',
    summary: 'Create a product',
    permission: 'products.manage',
    status: 201,
    body: productBody.extend({ status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE') }),
    handler: async ({ body, user, ip }) => {
      if (await prisma.product.findUnique({ where: { productCode: body.productCode } })) {
        throw new AppError('CONFLICT', `Product code ${body.productCode} already exists.`, { fields: [{ path: 'productCode', message: 'Already exists.' }] });
      }
      const created = await prisma.product.create({
        data: { ...body, packageSize: Number(body.packageSize), moq: Number(body.moq), createdById: user.id, updatedById: user.id },
      });
      await audit.write({ actorId: user.id, action: 'product.created', entity: 'product', entityId: created.id, after: productOut(created), ip });
      return productOut(created);
    },
  });

  r.add({
    method: 'get',
    path: '/products/:id',
    tag: 'Products',
    summary: 'Product details (current price only for price-master viewers)',
    permission: ['products.view', 'pricing.view'],
    params: idParam,
    handler: async ({ params, user }) => {
      const p = await prisma.product.findUnique({ where: { id: params.id } });
      if (!p) throw notFound('Product');
      const today = todayIst();
      const showPrices = user.permissions.has('pricing.view');
      const [price, usage] = await Promise.all([
        showPrices ? currentPrices(prisma, [p.id], today).then((m) => m.get(p.id) ?? null) : null,
        prisma.quotationItem.count({ where: { productId: p.id, quotation: { status: { not: 'DRAFT' } } } }),
      ]);
      return { ...productOut(p), currentPrice: showPrices ? (price ? priceOut(price, today) : null) : undefined, issuedQuotationLines: usage };
    },
  });

  r.add({
    method: 'put',
    path: '/products/:id',
    tag: 'Products',
    summary: 'Update a product. Issued quotations keep their own snapshot and are not affected.',
    permission: 'products.manage',
    params: idParam,
    body: productBody.partial(),
    handler: async ({ params, body, user, ip }) => {
      const before = await prisma.product.findUnique({ where: { id: params.id } });
      if (!before) throw notFound('Product');
      if (body.productCode && body.productCode !== before.productCode && (await prisma.product.findUnique({ where: { productCode: body.productCode } }))) {
        throw new AppError('CONFLICT', `Product code ${body.productCode} already exists.`, { fields: [{ path: 'productCode', message: 'Already exists.' }] });
      }
      const { packageSize, moq, ...rest } = body;
      const updated = await prisma.product.update({
        where: { id: params.id },
        data: {
          ...rest,
          ...(packageSize !== undefined ? { packageSize: Number(packageSize) } : {}),
          ...(moq !== undefined ? { moq: Number(moq) } : {}),
          updatedById: user.id,
        },
      });
      const action = body.status && body.status !== before.status ? (body.status === 'ACTIVE' ? 'product.activated' : 'product.deactivated') : 'product.updated';
      await audit.write({ actorId: user.id, action, entity: 'product', entityId: params.id, ...diff(productOut(before), productOut(updated)), ip });
      return productOut(updated);
    },
  });

  // ---------------------------------------------------------------- Price master (admin only)

  r.add({
    method: 'get',
    path: '/products/:id/price-history',
    tag: 'Pricing',
    summary: 'All price versions of a product',
    permission: 'pricing.view',
    params: idParam,
    handler: async ({ req, params }) => {
      assertNotPhone(req);
      const today = todayIst();
      const rows = await prisma.productPrice.findMany({ where: { productId: params.id }, orderBy: { version: 'desc' } });
      const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.createdById).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } });
      const names = new Map(users.map((u) => [u.id, u.name]));
      return rows.map((p) => ({ ...priceOut(p, today), createdByName: p.createdById ? (names.get(p.createdById) ?? null) : null }));
    },
  });

  r.add({
    method: 'post',
    path: '/products/:id/prices',
    tag: 'Pricing',
    summary: 'Add a new approved price version effective from a date (the previous open version ends that day)',
    permission: 'pricing.manage',
    status: 201,
    params: idParam,
    body: priceBody,
    handler: async ({ req, params, body, user, ip }) => {
      assertNotPhone(req);
      const product = await prisma.product.findUnique({ where: { id: params.id } });
      if (!product) throw notFound('Product');
      return prisma.$transaction(async (tx) => {
        const latest = await tx.productPrice.findFirst({ where: { productId: params.id, OR: [{ retiredAt: null }, { retiredAt: { isSet: false } }] }, orderBy: { effectiveFrom: 'desc' } });
        if (latest && body.effectiveFrom <= latest.effectiveFrom) {
          throw new AppError('VALIDATION_ERROR', `The new price must start after ${toIsoDate(latest.effectiveFrom)}, when the latest version starts.`, { fields: [{ path: 'effectiveFrom', message: 'Must be later than the latest version.' }] });
        }
        if (latest && (!latest.effectiveTo || latest.effectiveTo > body.effectiveFrom)) {
          await tx.productPrice.update({ where: { id: latest.id }, data: { effectiveTo: body.effectiveFrom } });
        }
        const max = await tx.productPrice.aggregate({ where: { productId: params.id }, _max: { version: true } });
        const created = await tx.productPrice.create({
          data: { productId: params.id, version: (max._max.version ?? 0) + 1, listPrice: Number(body.listPrice), unitPrice: Number(body.unitPrice), discountPercent: Number(body.discountPercent), effectiveFrom: body.effectiveFrom, note: body.note ?? null, createdById: user.id },
        });
        // Price values go to the protected audit table only, never to application logs.
        await audit.tx(tx, {
          actorId: user.id,
          action: 'pricing.price_version_added',
          entity: 'product',
          entityId: params.id,
          before: latest ? { version: latest.version, listPrice: latest.listPrice, unitPrice: latest.unitPrice, discountPercent: latest.discountPercent } : undefined,
          after: { version: created.version, listPrice: created.listPrice, unitPrice: created.unitPrice, discountPercent: created.discountPercent, effectiveFrom: toIsoDate(created.effectiveFrom) },
          ip,
        });
        return priceOut(created, todayIst());
      });
    },
  });

  r.add({
    method: 'post',
    path: '/products/:id/prices/:priceId/retire',
    tag: 'Pricing',
    summary: 'Retire a price version (for example, entered in error). Issued quotations are unaffected.',
    permission: 'pricing.manage',
    params: z.object({ id: z.string().uuid(), priceId: z.string().uuid() }),
    body: z.object({ reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(500) }),
    handler: async ({ req, params, body, user, ip }) => {
      assertNotPhone(req);
      const p = await prisma.productPrice.findUnique({ where: { id: params.priceId } });
      if (!p || p.productId !== params.id) throw notFound('Price version');
      if (p.retiredAt) throw new AppError('INVALID_STATE', 'This price version is already retired.');
      const updated = await prisma.productPrice.update({ where: { id: p.id }, data: { retiredAt: new Date(), retiredById: user.id } });
      await audit.write({ actorId: user.id, action: 'pricing.price_version_retired', entity: 'product', entityId: params.id, metadata: { version: p.version, reason: body.reason }, ip });
      return priceOut(updated, todayIst());
    },
  });

  r.add({
    method: 'get',
    path: '/pricing/overview',
    tag: 'Pricing',
    summary: 'Every product with its current approved price, next scheduled price and applicable rule',
    permission: 'pricing.view',
    query: z.object({ templateId: z.string().uuid().optional() }),
    handler: async ({ req, query }) => {
      assertNotPhone(req);
      const today = todayIst();
      const products = await prisma.product.findMany({ orderBy: { name: 'asc' } });
      const ids = products.map((p) => p.id);
      const [current, scheduled, templates] = await Promise.all([
        currentPrices(prisma, ids, today),
        prisma.productPrice.findMany({ where: { productId: { in: ids }, OR: [{ retiredAt: null }, { retiredAt: { isSet: false } }], effectiveFrom: { gt: today } }, orderBy: { effectiveFrom: 'asc' } }),
        prisma.quotationTemplate.findMany({ where: { active: true }, select: { id: true, name: true } }),
      ]);
      const templateId = query.templateId ?? templates[0]?.id;
      const rules = templateId ? await applicableRules(prisma, ids, templateId, today) : new Map();
      return {
        templateId: templateId ?? null,
        templates,
        rows: products.map((p) => {
          const cur = current.get(p.id);
          const next = scheduled.find((s) => s.productId === p.id);
          const rule = rules.get(p.id);
          return {
            product: productOut(p),
            current: cur ? priceOut(cur, today) : null,
            next: next ? priceOut(next, today) : null,
            rule: rule ? { id: rule.id, name: rule.name, scope: rule.scope, gstRate: rule.gstRate.toFixed(2), clientApproved: rule.clientApproved } : null,
          };
        }),
      };
    },
  });
}
