import { z } from 'zod';
import { AppError, DECIMAL_RE, dec, diff, idParam, isoDate, notFound, toIsoDate, type ApiRegistry } from '@nexzi/server-core';
import { prisma, Prisma } from '../db';
import { audit } from '../audit';
import { assertNotPhone } from '../quotations/service';
import { calculateQuotation } from '../pricing/engine';
import { toRuleParams } from '../pricing/resolve';

const pct = (label: string) =>
  z
    .string()
    .trim()
    .regex(DECIMAL_RE, `${label} must be a number.`)
    .refine((v) => dec(v).gte(0) && dec(v).lte(100), `${label} must be between 0 and 100.`);

const ruleFields = z.object({
  name: z.string().trim().min(2, 'Name the rule.').max(120),
  scope: z.enum(['GLOBAL', 'TEMPLATE', 'PRODUCT']),
  productId: z.string().uuid().nullish(),
  templateId: z.string().uuid().nullish(),
  basePrice: z.enum(['UNIT_PRICE', 'LIST_PRICE']),
  priceBasis: z.enum(['PER_PACK', 'PER_UOM']),
  discountMode: z.enum(['NONE', 'PERCENT']),
  maxDiscountPercent: pct('Maximum discount').nullish(),
  gstMode: z.enum(['EXCLUSIVE', 'INCLUSIVE', 'NOT_APPLICABLE']),
  gstRate: pct('GST rate'),
  freightMode: z.enum(['NOT_APPLICABLE', 'INCLUDED', 'EXTRA_AT_ACTUALS', 'FIXED_PER_QUOTATION', 'PER_UNIT', 'PERCENT_OF_TAXABLE']),
  freightValue: z
    .string()
    .trim()
    .regex(DECIMAL_RE, 'Freight value must be a number.')
    .refine((v) => dec(v).gte(0), 'Freight value cannot be negative.')
    .nullish(),
  freightGstApplicable: z.boolean(),
  unitScale: z.number().int().min(0).max(4),
  roundingRule: z.enum(['HALF_UP', 'HALF_EVEN', 'UP', 'DOWN']),
  roundGrandTotal: z.boolean(),
  effectiveFrom: isoDate,
  effectiveTo: isoDate.nullish(),
  active: z.boolean(),
  notes: z.string().trim().max(1000).nullish(),
});

type RuleFields = z.output<typeof ruleFields>;

function check(v: Partial<RuleFields>) {
  const fields: { path: string; message: string }[] = [];
  if (v.scope === 'PRODUCT' && !v.productId) fields.push({ path: 'productId', message: 'Choose the product this rule applies to.' });
  if (v.scope === 'TEMPLATE' && !v.templateId) fields.push({ path: 'templateId', message: 'Choose the template this rule applies to.' });
  if (['FIXED_PER_QUOTATION', 'PER_UNIT', 'PERCENT_OF_TAXABLE'].includes(v.freightMode ?? '') && !v.freightValue) fields.push({ path: 'freightValue', message: 'Enter the freight value for this freight mode.' });
  if (v.effectiveTo && v.effectiveFrom && v.effectiveTo <= v.effectiveFrom) fields.push({ path: 'effectiveTo', message: 'Must be after the start date.' });
  if (fields.length) throw new AppError('VALIDATION_ERROR', fields[0].message, { fields });
}

function normalise(v: Partial<RuleFields>) {
  const rawFreight = v.freightMode === undefined ? v.freightValue : ['FIXED_PER_QUOTATION', 'PER_UNIT', 'PERCENT_OF_TAXABLE'].includes(v.freightMode) ? v.freightValue : null;
  return {
    ...v,
    ...(v.gstRate !== undefined ? { gstRate: Number(v.gstRate) } : {}),
    ...(v.maxDiscountPercent !== undefined ? { maxDiscountPercent: v.maxDiscountPercent === null ? null : Number(v.maxDiscountPercent) } : {}),
    productId: v.scope === undefined ? v.productId : v.scope === 'PRODUCT' ? v.productId : null,
    templateId: v.scope === undefined ? v.templateId : v.scope === 'TEMPLATE' ? v.templateId : null,
    freightValue: rawFreight === undefined ? undefined : rawFreight === null ? null : Number(rawFreight),
  };
}

const ruleOut = (r: Prisma.PricingRuleGetPayload<{ include: { product: { select: { id: true; name: true; productCode: true } }; template: { select: { id: true; name: true } } } }>) => ({
  ...r,
  maxDiscountPercent: r.maxDiscountPercent?.toFixed(2) ?? null,
  gstRate: r.gstRate.toFixed(2),
  freightValue: r.freightValue?.toFixed(2) ?? null,
  effectiveFrom: toIsoDate(r.effectiveFrom),
  effectiveTo: toIsoDate(r.effectiveTo),
});

const include = { product: { select: { id: true, name: true, productCode: true } }, template: { select: { id: true, name: true } } } as const;

export function registerPricingRuleRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/pricing-rules',
    tag: 'Pricing',
    summary: 'Pricing rules (discount, GST, freight, rounding) per product, template or globally',
    permission: 'pricing.view',
    handler: async ({ req }) => {
      assertNotPhone(req);
      const rows = await prisma.pricingRule.findMany({ include, orderBy: [{ active: 'desc' }, { scope: 'desc' }, { name: 'asc' }] });
      return rows.map(ruleOut);
    },
  });

  r.add({
    method: 'post',
    path: '/pricing-rules',
    tag: 'Pricing',
    summary: 'Create a pricing rule',
    permission: 'pricing.manage',
    status: 201,
    body: ruleFields,
    handler: async ({ req, body, user, ip }) => {
      assertNotPhone(req);
      check(body);
      const created = await prisma.pricingRule.create({ data: { ...normalise(body), createdById: user.id, updatedById: user.id } as Prisma.PricingRuleUncheckedCreateInput, include });
      await audit.write({ actorId: user.id, action: 'pricing.rule_created', entity: 'pricing_rule', entityId: created.id, after: ruleOut(created), ip });
      return ruleOut(created);
    },
  });

  r.add({
    method: 'put',
    path: '/pricing-rules/:id',
    tag: 'Pricing',
    summary: 'Update a pricing rule. Issued quotations keep the rule values they were issued with.',
    permission: 'pricing.manage',
    params: idParam,
    body: ruleFields.partial(),
    handler: async ({ req, params, body, user, ip }) => {
      assertNotPhone(req);
      const before = await prisma.pricingRule.findUnique({ where: { id: params.id }, include });
      if (!before) throw notFound('Pricing rule');
      const merged = { ...ruleOut(before), ...body } as unknown as Partial<RuleFields>;
      check({ ...merged, effectiveFrom: body.effectiveFrom ?? before.effectiveFrom, effectiveTo: body.effectiveTo === undefined ? before.effectiveTo : body.effectiveTo });
      const data = normalise({ ...body, scope: body.scope ?? before.scope, freightMode: body.freightMode ?? before.freightMode, productId: body.productId ?? before.productId, templateId: body.templateId ?? before.templateId, freightValue: body.freightValue === undefined ? before.freightValue?.toString() : body.freightValue });
      const updated = await prisma.pricingRule.update({ where: { id: params.id }, data: { ...data, updatedById: user.id } as Prisma.PricingRuleUncheckedUpdateInput, include });
      await audit.write({ actorId: user.id, action: 'pricing.rule_updated', entity: 'pricing_rule', entityId: params.id, ...diff(ruleOut(before), ruleOut(updated)), ip });
      return ruleOut(updated);
    },
  });

  r.add({
    method: 'post',
    path: '/pricing-rules/:id/client-approval',
    tag: 'Pricing',
    summary: 'Record that a rule has (or has not) been reconciled with the client\'s sample quotations',
    permission: 'pricing.manage',
    params: idParam,
    body: z.object({ approved: z.boolean(), evidence: z.string().trim().min(5, 'Describe the sample quotations checked (at least 5 characters).').max(1000) }),
    handler: async ({ params, body, user, ip }) => {
      const before = await prisma.pricingRule.findUnique({ where: { id: params.id } });
      if (!before) throw notFound('Pricing rule');
      await prisma.pricingRule.update({ where: { id: params.id }, data: { clientApproved: body.approved, updatedById: user.id } });
      await audit.write({ actorId: user.id, action: 'pricing.rule_approval_changed', entity: 'pricing_rule', entityId: params.id, before: { clientApproved: before.clientApproved }, after: { clientApproved: body.approved }, metadata: { evidence: body.evidence }, ip });
      return { id: params.id, clientApproved: body.approved };
    },
  });

  r.add({
    method: 'post',
    path: '/pricing-rules/:id/simulate',
    tag: 'Pricing',
    summary: 'Run the engine for a sample line under this rule (to compare with the client\'s sample quotations)',
    permission: 'pricing.view',
    params: idParam,
    body: z.object({
      quantity: z.string().regex(DECIMAL_RE),
      packageSize: z.string().regex(DECIMAL_RE),
      listPrice: z.string().regex(DECIMAL_RE),
      unitPrice: z.string().regex(DECIMAL_RE),
      discountPercent: z.string().regex(DECIMAL_RE),
    }),
    handler: async ({ params, body }) => {
      const rule = await prisma.pricingRule.findUnique({ where: { id: params.id } });
      if (!rule) throw notFound('Pricing rule');
      return calculateQuotation([{ ...body, rule: toRuleParams(rule) }]);
    },
  });
}
