import type { Prisma } from '../../generated/client';
import { prisma, type Tx } from '../db';
import type { RuleParams } from './engine';
import { istParts } from '../numbering';

type Client = Tx | typeof prisma;
export type PriceRow = Prisma.ProductPriceGetPayload<object>;
export type RuleRow = Prisma.PricingRuleGetPayload<object>;

/** Today's calendar date in IST, as UTC midnight (the form DATE columns are compared in). */
export function todayIst(now = new Date()): Date {
  const p = istParts(now);
  return new Date(`${p.yyyy}-${p.mm}-${p.dd}T00:00:00Z`);
}

const effectiveAt = (at: Date) => ({
  effectiveFrom: { lte: at },
  OR: [{ effectiveTo: null }, { effectiveTo: { isSet: false } }, { effectiveTo: { gt: at } }],
});

/** The approved price version in force on a date for each product (latest effective-from wins). */
export async function currentPrices(client: Client, productIds: string[], at: Date): Promise<Map<string, PriceRow>> {
  if (!productIds.length) return new Map();
  const rows = await client.productPrice.findMany({
    where: {
      productId: { in: productIds },
      AND: [
        { OR: [{ retiredAt: null }, { retiredAt: { isSet: false } }] },
        effectiveAt(at),
      ],
    },
    orderBy: [{ effectiveFrom: 'desc' }, { version: 'desc' }],
  });
  const map = new Map<string, PriceRow>();
  for (const r of rows) if (!map.has(r.productId)) map.set(r.productId, r);
  return map;
}

const SPECIFICITY = { PRODUCT: 3, TEMPLATE: 2, GLOBAL: 1 } as const;

/** The most specific active pricing rule for each product: product rule, then template rule, then global. */
export async function applicableRules(client: Client, productIds: string[], templateId: string, at: Date): Promise<Map<string, RuleRow>> {
  if (!productIds.length) return new Map();
  const rules = await client.pricingRule.findMany({
    where: {
      active: true,
      AND: [
        effectiveAt(at),
        { OR: [{ scope: 'GLOBAL' }, { scope: 'TEMPLATE', templateId }, { scope: 'PRODUCT', productId: { in: productIds } }] },
      ],
    },
    orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
  });
  const map = new Map<string, RuleRow>();
  for (const pid of productIds) {
    const candidates = rules.filter((r) => r.scope !== 'PRODUCT' || r.productId === pid).sort((a, b) => SPECIFICITY[b.scope] - SPECIFICITY[a.scope]);
    if (candidates[0]) map.set(pid, candidates[0]);
  }
  return map;
}

export function toRuleParams(r: RuleRow): RuleParams {
  return {
    id: r.id,
    name: r.name,
    basePrice: r.basePrice,
    priceBasis: r.priceBasis,
    discountMode: r.discountMode,
    maxDiscountPercent: r.maxDiscountPercent?.toString() ?? null,
    gstMode: r.gstMode,
    gstRate: r.gstRate.toString(),
    freightMode: r.freightMode,
    freightValue: r.freightValue?.toString() ?? null,
    freightGstApplicable: r.freightGstApplicable,
    unitScale: r.unitScale,
    roundingRule: r.roundingRule,
    roundGrandTotal: r.roundGrandTotal,
    clientApproved: r.clientApproved,
  };
}
