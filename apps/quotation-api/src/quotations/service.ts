import { z } from 'zod';
import { AppError, DECIMAL_RE, FileStorage, dec, forbidden, invalidState, isoDate, notFound, type AuthUser, type FieldIssue } from '@nexzi/server-core';
import { prisma, Prisma, type Tx } from '../db';
import { audit } from '../audit';
import { config } from '../config';
import { calculateQuotation, type CalculationResult, type LineInput, type RuleParams } from '../pricing/engine';
import { applicableRules, currentPrices, todayIst, toRuleParams } from '../pricing/resolve';
import { allocateQuotationNumber, revisionNumber } from '../numbering';
import { getSetting } from '../settings';
import { renderQuotationHtml, renderQuotationPdf, type RenderData } from '../templates/render';

export const storage = new FileStorage(config.STORAGE_DIR);

// ---------------------------------------------------------------- Input

const decimalString = (label: string, scale = 3) =>
  z
    .string()
    .trim()
    .regex(DECIMAL_RE, `${label} must be a number.`)
    .refine((v) => (v.split('.')[1]?.length ?? 0) <= scale, `${label} allows at most ${scale} decimal places.`);

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

export const itemInput = z.object({
  productId: z.string().uuid('Choose a product.'),
  quantity: decimalString('Quantity', 3),
  /** Only honoured for users with quotations.override_price; otherwise must equal the approved value. */
  listPrice: decimalString('List price', 2).optional(),
  unitPrice: decimalString('Unit price', 2).optional(),
  discountPercent: decimalString('Discount', 2).optional(),
});

export const quotationInput = z.object({
  customerId: z.string().uuid('Choose a customer.'),
  contactId: z.string().uuid().nullish(),
  templateId: z.string().uuid('Choose a template.'),
  subject: z.string().trim().min(1, 'Enter the subject.').max(300),
  reference: optText(300),
  customerInquiry: optText(4000),
  quotationDate: isoDate,
  deliveryTerms: optText(1000),
  paymentTerms: optText(1000),
  priceValidityDays: z.number().int().min(1).max(365).nullish(),
  additionalNotes: optText(2000),
  items: z.array(itemInput).max(50, 'A quotation can have at most 50 lines.'),
  /** Idempotency key generated once per form, so a repeated submit cannot create a second draft. */
  clientRequestId: z.string().uuid().optional(),
});
export type QuotationInput = z.output<typeof quotationInput>;

// ---------------------------------------------------------------- Access helpers

export const canViewAll = (u: AuthUser) => u.permissions.has('quotations.view_all');

export function ownershipFilter(u: AuthUser): Prisma.QuotationWhereInput {
  return canViewAll(u) ? {} : { createdById: u.id };
}

export async function loadVisibleQuotation(id: string, u: AuthUser) {
  const q = await prisma.quotation.findUnique({ where: { id }, include: { items: { orderBy: { lineNo: 'asc' } } } });
  // Another user's quotation is reported as not found, so its existence is not disclosed.
  if (!q || (!canViewAll(u) && q.createdById !== u.id)) throw notFound('Quotation');
  return q;
}

/**
 * Pricing and quotation creation are not available on phones (specification section 2). Tablets are
 * allowed. This is a best-effort server check on the client hints / user agent, in addition to the UI.
 */
export function assertNotPhone(req: { get(name: string): string | undefined }) {
  if (!config.BLOCK_MOBILE_PRICING) return;
  const mobileHint = req.get('sec-ch-ua-mobile') === '?1';
  const ua = req.get('user-agent') ?? '';
  const phoneUa = /iPhone|iPod|Windows Phone|Android.+Mobile|Mobile.+Firefox|BlackBerry|Opera Mini/i.test(ua);
  if (mobileHint || phoneUa) throw new AppError('FORBIDDEN', 'Quotation creation and pricing are available on desktop and tablet only.', { reason: 'MOBILE_BLOCKED' });
}

// ---------------------------------------------------------------- Calculation

export interface PricedLine {
  lineNo: number;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  packageSize: string;
  uom: 'LITRE' | 'KG';
  moq: string;
  quantity: string;
  priceVersionId: string;
  pricingRuleId: string;
  priceOverridden: boolean;
  rule: RuleParams;
  approved: { listPrice: string; unitPrice: string; discountPercent: string };
}

export interface Priced {
  lines: PricedLine[];
  calc: CalculationResult;
}

const sameDecimal = (a: string, b: string) => dec(a).eq(dec(b));

/**
 * Resolves every line against the approved masters and runs the engine. This is the only place a
 * price enters a quotation: values a non-privileged user sends that differ from the approved values
 * are rejected (and audited), and client-sent totals are never read.
 */
export async function priceLines(client: Tx | typeof prisma, user: AuthUser, templateId: string, items: z.output<typeof itemInput>[], ip: string | null, opts: { requireLines: boolean }): Promise<Priced> {
  const issues: FieldIssue[] = [];
  if (opts.requireLines && items.length === 0) throw new AppError('VALIDATION_ERROR', 'Add at least one product.', { fields: [{ path: 'items', message: 'Add at least one product.' }] });
  const ids = [...new Set(items.map((i) => i.productId))];
  const at = todayIst();
  const [products, prices, rules] = await Promise.all([
    client.product.findMany({ where: { id: { in: ids } } }),
    currentPrices(client, ids, at),
    applicableRules(client, ids, templateId, at),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const canOverride = user.permissions.has('quotations.override_price');
  const lines: PricedLine[] = [];
  const engineInput: LineInput[] = [];
  const attempted: { line: number; field: string }[] = [];

  items.forEach((item, i) => {
    const path = (f: string) => `items.${i}.${f}`;
    const p = byId.get(item.productId);
    if (!p) return issues.push({ path: path('productId'), message: 'This product does not exist.' });
    if (p.status !== 'ACTIVE') return issues.push({ path: path('productId'), message: `${p.name} is inactive and cannot be quoted.` });
    const price = prices.get(p.id);
    if (!price) return issues.push({ path: path('productId'), message: `${p.name} has no approved price in force today. An administrator must add one in Pricing.` });
    const ruleRow = rules.get(p.id);
    if (!ruleRow) return issues.push({ path: path('productId'), message: `No pricing rule applies to ${p.name}. An administrator must configure one in Pricing → Rules.` });
    const rule = toRuleParams(ruleRow);
    const qty = dec(item.quantity);
    if (qty.lte(0)) issues.push({ path: path('quantity'), message: 'Quantity must be greater than zero.' });
    else if (qty.lt(p.moq.toString())) issues.push({ path: path('quantity'), message: `Below the minimum order quantity of ${p.moq.toString().replace(/\.?0+$/, '')}.` });

    const approved = { listPrice: price.listPrice.toFixed(2), unitPrice: price.unitPrice.toFixed(2), discountPercent: price.discountPercent.toFixed(2) };
    const chosen = { ...approved };
    let overridden = false;
    for (const field of ['listPrice', 'unitPrice', 'discountPercent'] as const) {
      const sent = item[field];
      if (sent === undefined || sameDecimal(sent, approved[field])) continue;
      if (!canOverride) {
        attempted.push({ line: i + 1, field });
        continue;
      }
      chosen[field] = dec(sent).toFixed(2);
      overridden = true;
    }
    const disc = dec(chosen.discountPercent);
    if (disc.lt(0) || disc.gt(100)) issues.push({ path: path('discountPercent'), message: 'Discount must be between 0 and 100%.' });
    else if (rule.discountMode === 'NONE' && disc.gt(0)) issues.push({ path: path('discountPercent'), message: `The pricing rule "${rule.name}" does not allow a discount.` });
    else if (overridden && rule.maxDiscountPercent !== null && disc.gt(rule.maxDiscountPercent)) issues.push({ path: path('discountPercent'), message: `Discount cannot exceed ${rule.maxDiscountPercent}% under the rule "${rule.name}".` });
    if (dec(chosen.listPrice).lt(0) || dec(chosen.unitPrice).lt(0)) issues.push({ path: path('unitPrice'), message: 'Prices cannot be negative.' });

    lines.push({
      lineNo: i + 1,
      productId: p.id,
      productCode: p.productCode,
      productName: p.name,
      description: p.description,
      packageSize: p.packageSize.toString(),
      uom: p.uom,
      moq: p.moq.toString(),
      quantity: qty.toString(),
      priceVersionId: price.id,
      pricingRuleId: ruleRow.id,
      priceOverridden: overridden,
      rule,
      approved,
    });
    engineInput.push({ quantity: qty.toString(), packageSize: p.packageSize.toString(), listPrice: chosen.listPrice, unitPrice: chosen.unitPrice, discountPercent: chosen.discountPercent, rule });
  });

  if (attempted.length) {
    // Crafted or tampered request: never silently "correct" it — refuse and record the attempt.
    await audit.write({ actorId: user.id, action: 'quotation.price_override_rejected', entity: 'quotation', entityId: null, ip, metadata: { lines: attempted } });
    throw new AppError('PRICE_OVERRIDE_FORBIDDEN', 'You are not authorised to change prices or discounts. Approved pricing is applied automatically.', {
      fields: attempted.map((a) => ({ path: `items.${a.line - 1}.${a.field}`, message: 'Approved value only.' })),
    });
  }
  if (issues.length) throw new AppError('VALIDATION_ERROR', issues.length === 1 ? issues[0].message : 'Please correct the highlighted lines.', { fields: issues });
  return { lines, calc: calculateQuotation(engineInput) };
}

/** Terms are editable only with quotations.edit_terms; otherwise the customer/system defaults apply. */
async function resolveTerms(client: Tx | typeof prisma, user: AuthUser, input: QuotationInput, customer: { defaultPaymentTerms: string | null; defaultDeliveryTerms: string | null }) {
  const defaults = await getSetting('quotationDefaults', client);
  const fallback = { deliveryTerms: customer.defaultDeliveryTerms, paymentTerms: customer.defaultPaymentTerms, priceValidityDays: defaults.priceValidityDays };
  if (user.permissions.has('quotations.edit_terms')) {
    return { deliveryTerms: input.deliveryTerms ?? null, paymentTerms: input.paymentTerms ?? null, priceValidityDays: input.priceValidityDays ?? null };
  }
  const changed = (['deliveryTerms', 'paymentTerms', 'priceValidityDays'] as const).filter((k) => input[k] !== undefined && input[k] !== null && input[k] !== fallback[k]);
  if (changed.length) throw new AppError('FORBIDDEN', 'You are not authorised to change delivery, payment or validity terms. Customer defaults apply.', { fields: changed.map((k) => ({ path: k, message: 'Default value only.' })) });
  return fallback;
}

async function validateHeader(client: Tx | typeof prisma, input: QuotationInput) {
  const [customer, template] = await Promise.all([
    client.customer.findUnique({ where: { id: input.customerId } }),
    client.quotationTemplate.findUnique({ where: { id: input.templateId }, include: { versions: { where: { status: 'PUBLISHED' }, take: 1 } } }),
  ]);
  const fields: FieldIssue[] = [];
  if (!customer) fields.push({ path: 'customerId', message: 'This customer does not exist.' });
  else if (customer.status !== 'ACTIVE') fields.push({ path: 'customerId', message: 'This customer is inactive.' });
  if (!template || !template.active) fields.push({ path: 'templateId', message: 'Choose an active template.' });
  else if (!template.versions.length) fields.push({ path: 'templateId', message: 'This template has no published version yet. An administrator must publish one in Templates.' });
  let contact = null;
  if (input.contactId) {
    contact = await client.customerContact.findUnique({ where: { id: input.contactId } });
    if (!contact || contact.customerId !== input.customerId || !contact.active) fields.push({ path: 'contactId', message: 'Choose an active contact person of this customer.' });
  }
  if (fields.length) throw new AppError('VALIDATION_ERROR', fields[0].message, { fields });
  return { customer: customer!, template: template!, version: template!.versions[0], contact };
}

// ---------------------------------------------------------------- Render data

function addressLines(c: { addressLine1: string; addressLine2: string | null; city: string | null; state: string | null; pincode: string | null; country: string }) {
  const cityLine = [c.city, c.state].filter(Boolean).join(', ') + (c.pincode ? ` – ${c.pincode}` : '');
  return [c.addressLine1, c.addressLine2, cityLine.trim() || null, c.country && c.country !== 'India' ? c.country : null].filter((x): x is string => Boolean(x));
}

export function addDays(isoDay: string, days: number): string {
  return new Date(new Date(isoDay + 'T00:00:00Z').getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

async function buildRenderData(
  client: Tx | typeof prisma,
  q: { quotationDate: Date | string; subject: string; reference: string | null; customerInquiry: string | null; deliveryTerms: string | null; paymentTerms: string | null; priceValidityDays: number | null; additionalNotes: string | null; revisionNo: number; customerId: string; contactId: string | null; senderUserId: string },
  number: string,
  priced: { lines: Pick<PricedLine, 'lineNo' | 'productCode' | 'productName' | 'description' | 'packageSize' | 'uom' | 'moq' | 'quantity'>[]; calc: CalculationResult },
): Promise<RenderData> {
  const [company, customer, contact, sender] = await Promise.all([
    getSetting('company', client),
    client.customer.findUniqueOrThrow({ where: { id: q.customerId } }),
    q.contactId ? client.customerContact.findUnique({ where: { id: q.contactId } }) : null,
    client.user.findUniqueOrThrow({ where: { id: q.senderUserId } }),
  ]);
  const date = typeof q.quotationDate === 'string' ? q.quotationDate : q.quotationDate.toISOString().slice(0, 10);
  return {
    quotation: {
      number,
      date,
      subject: q.subject,
      reference: q.reference,
      customerInquiry: q.customerInquiry,
      deliveryTerms: q.deliveryTerms,
      paymentTerms: q.paymentTerms,
      priceValidityDays: q.priceValidityDays,
      validUntil: q.priceValidityDays ? addDays(date, q.priceValidityDays) : null,
      additionalNotes: q.additionalNotes,
      revisionNo: q.revisionNo,
    },
    company,
    customer: { customerCode: customer.customerCode, companyName: customer.companyName, addressLines: addressLines(customer), gstin: customer.gstin, phone: customer.phone, email: customer.email },
    contact: contact ? { name: contact.name, designation: contact.designation, phone: contact.phone, email: contact.email } : null,
    sender: { name: sender.name, designation: sender.designation, phone: sender.phone, email: sender.email, engineerCode: sender.engineerCode },
    items: priced.lines.map((l, i) => {
      const c = priced.calc.lines[i];
      return {
        lineNo: l.lineNo,
        productCode: l.productCode,
        productName: l.productName,
        description: l.description,
        packageSize: l.packageSize,
        uom: l.uom,
        moq: l.moq,
        quantity: l.quantity,
        listPrice: c.listPrice,
        unitPrice: c.unitPrice,
        discountPercent: c.discountPercent,
        landingPrice: c.landingPrice,
        taxableAmount: c.taxableAmount,
        gstRate: c.gstRate,
        gstAmount: c.gstAmount,
        freightAmount: c.freightAmount,
        lineTotal: c.lineTotal,
      };
    }),
    totals: priced.calc.totals,
    freightNotes: priced.calc.freightNotes,
  };
}

// ---------------------------------------------------------------- Preview

export async function previewQuotation(user: AuthUser, input: QuotationInput, ip: string | null, includeDocument: boolean) {
  const header = await validateHeader(prisma, input);
  const terms = await resolveTerms(prisma, user, input, header.customer);
  const priced = await priceLines(prisma, user, input.templateId, input.items, ip, { requireLines: false });
  const result = { calculation: describeCalculation(priced), terms, templateApproved: header.version.clientApproved };
  if (!includeDocument) return result;
  const data = await buildRenderData(prisma, { ...input, ...terms, contactId: input.contactId ?? null, revisionNo: 0, senderUserId: user.id }, 'DRAFT', priced);
  return { ...result, html: renderQuotationHtml(header.version, data, { draft: true }) };
}

export function describeCalculation(priced: Priced) {
  return {
    lines: priced.lines.map((l, i) => ({
      lineNo: l.lineNo,
      productId: l.productId,
      productCode: l.productCode,
      productName: l.productName,
      description: l.description,
      packageSize: l.packageSize,
      uom: l.uom,
      moq: l.moq,
      quantity: l.quantity,
      priceOverridden: l.priceOverridden,
      approved: l.approved,
      ruleName: l.rule.name,
      ...priced.calc.lines[i],
    })),
    totals: priced.calc.totals,
    freightNotes: priced.calc.freightNotes,
    rulesApproved: priced.calc.rulesApproved,
  };
}

// ---------------------------------------------------------------- Persistence

function itemRows(priced: Priced) {
  return priced.lines.map((l, i) => {
    const c = priced.calc.lines[i];
    return {
      lineNo: l.lineNo,
      productId: l.productId,
      productCode: l.productCode,
      productName: l.productName,
      description: l.description,
      packageSize: Number(l.packageSize),
      uom: l.uom,
      moq: Number(l.moq),
      quantity: Number(l.quantity),
      listPrice: Number(c.listPrice),
      unitPrice: Number(c.unitPrice),
      discountPercent: Number(c.discountPercent),
      discountAmount: Number(c.discountAmount),
      landingPrice: Number(c.landingPrice),
      taxableAmount: Number(c.taxableAmount),
      gstRate: Number(c.gstRate),
      gstAmount: Number(c.gstAmount),
      freightAmount: Number(dec(c.freightAmount).add(c.freightGstAmount).toFixed(2)),
      lineTotal: Number(c.lineTotal),
      priceVersionId: l.priceVersionId,
      pricingRuleId: l.pricingRuleId,
      priceOverridden: l.priceOverridden,
      ruleSnapshot: { ...l.rule, approved: l.approved } as object,
    };
  });
}

const totalsData = (calc: CalculationResult) => ({
  subtotal: Number(calc.totals.subtotal),
  discountTotal: Number(calc.totals.discountTotal),
  taxableTotal: Number(calc.totals.taxableTotal),
  gstTotal: Number(calc.totals.gstTotal),
  freightTotal: Number(calc.totals.freightTotal),
  roundOff: Number(calc.totals.roundOff),
  grandTotal: Number(calc.totals.grandTotal),
  freightNote: calc.freightNotes.join(',') || null,
});

export async function createDraft(user: AuthUser, input: QuotationInput, ip: string | null) {
  if (input.clientRequestId) {
    const existing = await prisma.quotation.findFirst({ where: { clientRequestId: input.clientRequestId } });
    if (existing) {
      if (existing.createdById !== user.id) throw new AppError('CONFLICT', 'This request was already used.');
      return { quotation: existing, replayed: true };
    }
  }
  const header = await validateHeader(prisma, input);
  const terms = await resolveTerms(prisma, user, input, header.customer);
  const priced = await priceLines(prisma, user, input.templateId, input.items, ip, { requireLines: false });
  try {
    const quotation = await prisma.$transaction(async (tx) => {
      const q = await tx.quotation.create({
        data: {
          customerId: input.customerId,
          contactId: input.contactId ?? null,
          templateId: input.templateId,
          subject: input.subject,
          reference: input.reference ?? null,
          customerInquiry: input.customerInquiry ?? null,
          quotationDate: input.quotationDate,
          ...terms,
          additionalNotes: input.additionalNotes ?? null,
          senderUserId: user.id,
          clientRequestId: input.clientRequestId ?? null,
          createdById: user.id,
          updatedById: user.id,
          ...totalsData(priced.calc),
          items: { create: itemRows(priced) },
        },
      });
      await tx.quotation.update({ where: { id: q.id }, data: { rootId: q.id } });
      await audit.tx(tx, { actorId: user.id, action: 'quotation.draft_created', entity: 'quotation', entityId: q.id, after: { customerId: q.customerId, templateId: q.templateId, lines: priced.lines.length, overriddenLines: priced.lines.filter((l) => l.priceOverridden).map((l) => l.lineNo) }, ip });
      return q;
    });
    return { quotation, replayed: false };
  } catch (e) {
    // Two identical submits racing: the unique clientRequestId lets only one through.
    if ((e as { code?: string }).code === 'P2002' && input.clientRequestId) {
      const existing = await prisma.quotation.findFirst({ where: { clientRequestId: input.clientRequestId } });
      if (existing && existing.createdById === user.id) return { quotation: existing, replayed: true };
    }
    throw e;
  }
}

export async function updateDraft(user: AuthUser, id: string, input: QuotationInput, ip: string | null) {
  const current = await loadVisibleQuotation(id, user);
  if (current.status !== 'DRAFT') throw invalidState('Only draft quotations can be edited. Create a revision to change an issued quotation.');
  if (current.createdById !== user.id && !canViewAll(user)) throw forbidden();
  const header = await validateHeader(prisma, input);
  const terms = await resolveTerms(prisma, user, input, header.customer);
  const priced = await priceLines(prisma, user, input.templateId, input.items, ip, { requireLines: false });
  return prisma.$transaction(async (tx) => {
    const res = await tx.quotation.updateMany({
      where: { id, status: 'DRAFT', updatedAt: current.updatedAt },
      data: {
        customerId: input.customerId,
        contactId: input.contactId ?? null,
        templateId: input.templateId,
        subject: input.subject,
        reference: input.reference ?? null,
        customerInquiry: input.customerInquiry ?? null,
        quotationDate: input.quotationDate,
        ...terms,
        additionalNotes: input.additionalNotes ?? null,
        updatedById: user.id,
        ...totalsData(priced.calc),
      },
    });
    if (res.count !== 1) throw new AppError('CONFLICT', 'This draft was changed or issued in another window. Reload it and try again.');
    await tx.quotationItem.deleteMany({ where: { quotationId: id } });
    await tx.quotationItem.createMany({ data: itemRows(priced).map((r) => ({ ...r, quotationId: id })) });
    await audit.tx(tx, { actorId: user.id, action: 'quotation.draft_updated', entity: 'quotation', entityId: id, after: { lines: priced.lines.length, overriddenLines: priced.lines.filter((l) => l.priceOverridden).map((l) => l.lineNo) }, ip });
    return tx.quotation.findUniqueOrThrow({ where: { id } });
  });
}

export async function deleteDraft(user: AuthUser, id: string, ip: string | null) {
  const q = await loadVisibleQuotation(id, user);
  if (q.status !== 'DRAFT') throw invalidState('Issued quotations are never deleted. Cancel it instead.');
  if (q.createdById !== user.id && !canViewAll(user)) throw forbidden();
  await prisma.$transaction(async (tx) => {
    const res = await tx.quotation.deleteMany({ where: { id, status: 'DRAFT' } });
    if (res.count !== 1) throw invalidState('This draft was issued in the meantime.');
    await audit.tx(tx, { actorId: user.id, action: 'quotation.draft_deleted', entity: 'quotation', entityId: id, before: { subject: q.subject, customerId: q.customerId }, ip });
  });
}

/**
 * Issues a draft: re-prices every line against today's approved masters, allocates the number,
 * freezes the snapshot and template version, all in one transaction. The PDF is generated after the
 * commit; if that fails the quotation stays issued and the PDF can be regenerated from the snapshot.
 */
export async function issueQuotation(user: AuthUser, id: string, ip: string | null) {
  const pre = await loadVisibleQuotation(id, user);
  if (pre.status === 'ISSUED' && pre.issuedById === user.id) return { quotation: pre, replayed: true, pdfError: null as string | null };
  if (pre.status !== 'DRAFT') throw invalidState(`This quotation is already ${pre.status.toLowerCase()}.`);
  if (pre.createdById !== user.id && !canViewAll(user)) throw forbidden();

  const issued = await prisma.$transaction(
    async (tx) => {
      const locked = await tx.quotation.findUnique({ where: { id }, select: { status: true } });
      if (locked?.status !== 'DRAFT') throw invalidState('This quotation was issued in another window.');
      const q = await tx.quotation.findUniqueOrThrow({ where: { id }, include: { items: { orderBy: { lineNo: 'asc' } } } });
      const input: QuotationInput = {
        customerId: q.customerId,
        contactId: q.contactId,
        templateId: q.templateId,
        subject: q.subject,
        reference: q.reference,
        customerInquiry: q.customerInquiry,
        quotationDate: q.quotationDate,
        deliveryTerms: q.deliveryTerms,
        paymentTerms: q.paymentTerms,
        priceValidityDays: q.priceValidityDays,
        additionalNotes: q.additionalNotes,
        items: q.items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity.toString(),
          // An authorised override saved on the draft is re-validated for the issuing user.
          ...(it.priceOverridden ? { listPrice: it.listPrice.toFixed(2), unitPrice: it.unitPrice.toFixed(2), discountPercent: it.discountPercent.toFixed(2) } : {}),
        })),
      };
      const header = await validateHeader(tx, input);
      const terms = await resolveTerms(tx, user, input, header.customer);
      const priced = await priceLines(tx, user, q.templateId, input.items, ip, { requireLines: true });

      let number: string;
      if (q.revisionOfId) {
        const numbering = await getSetting('numbering', tx);
        const original = await tx.quotation.findUniqueOrThrow({ where: { id: q.revisionOfId } });
        const root = q.rootId && q.rootId !== q.id ? await tx.quotation.findUniqueOrThrow({ where: { id: q.rootId } }) : original;
        if (original.status !== 'ISSUED') throw invalidState('The quotation being revised is no longer issued.');
        if (numbering.revisionMode === 'SUFFIX' && root.quotationNumber) number = revisionNumber(numbering, root.quotationNumber, q.revisionNo);
        else number = (await allocateQuotationNumber(tx, (await tx.user.findUniqueOrThrow({ where: { id: user.id } })).engineerCode, new Date())).number;
        await tx.quotation.update({ where: { id: original.id }, data: { status: 'SUPERSEDED', updatedById: user.id } });
        await audit.tx(tx, { actorId: user.id, action: 'quotation.superseded', entity: 'quotation', entityId: original.id, before: { status: 'ISSUED' }, after: { status: 'SUPERSEDED', revisionId: q.id }, ip });
      } else {
        const me = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
        number = (await allocateQuotationNumber(tx, me.engineerCode, new Date())).number;
      }

      const renderData = await buildRenderData(tx, { ...q, ...terms }, number, priced);
      const validUntil = renderData.quotation.validUntil ? new Date(renderData.quotation.validUntil + 'T00:00:00Z') : null;
      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      await tx.quotationItem.createMany({ data: itemRows(priced).map((r) => ({ ...r, quotationId: id })) });
      const result = await tx.quotation.update({
        where: { id },
        data: {
          status: 'ISSUED',
          quotationNumber: number,
          ...terms,
          validUntil,
          templateVersionId: header.version.id,
          senderUserId: user.id,
          customerSnapshot: renderData.customer as object,
          senderSnapshot: renderData.sender as object,
          renderSnapshot: renderData as unknown as object,
          ...totalsData(priced.calc),
          issuedAt: new Date(),
          issuedById: user.id,
          updatedById: user.id,
        },
        include: { items: { orderBy: { lineNo: 'asc' } } },
      });
      await audit.tx(tx, {
        actorId: user.id,
        action: q.revisionOfId ? 'quotation.revision_issued' : 'quotation.issued',
        entity: 'quotation',
        entityId: id,
        before: { status: 'DRAFT' },
        after: { status: 'ISSUED', quotationNumber: number, templateVersionId: header.version.id, lines: priced.lines.length, overriddenLines: priced.lines.filter((l) => l.priceOverridden).map((l) => l.lineNo) },
        ip,
      });
      return result;
    },
    { timeout: 20_000 },
  );

  let pdfError: string | null = null;
  try {
    await generatePdf(issued.id, user.id, ip);
  } catch (e) {
    pdfError = e instanceof AppError ? e.message : 'The PDF could not be generated. The quotation is saved; try downloading again.';
  }
  return { quotation: await prisma.quotation.findUniqueOrThrow({ where: { id: issued.id }, include: { items: { orderBy: { lineNo: 'asc' } } } }), replayed: false, pdfError };
}

/** Renders the PDF from the stored snapshot and the frozen template version, and stores it. */
export async function generatePdf(id: string, actorId: string, ip: string | null): Promise<Buffer> {
  const q = await prisma.quotation.findUniqueOrThrow({ where: { id }, include: { templateVersion: true } });
  if (q.status === 'DRAFT' || !q.renderSnapshot || !q.templateVersion) throw invalidState('A PDF is produced when the quotation is issued.');
  const pdf = await renderQuotationPdf(q.templateVersion, q.renderSnapshot as unknown as RenderData, { draft: false });
  const saved = await storage.save(pdf, 'pdf', 'quotations');
  await prisma.quotation.update({ where: { id }, data: { pdfKey: saved.key, pdfSha256: saved.sha256, pdfGeneratedAt: new Date() } });
  await audit.write({ actorId, action: 'quotation.pdf_generated', entity: 'quotation', entityId: id, metadata: { sha256: saved.sha256, size: saved.size }, ip });
  return pdf;
}

/** The stored PDF, regenerated from the snapshot when missing. Issued output never changes. */
export async function getPdf(user: AuthUser, id: string, ip: string | null): Promise<{ pdf: Buffer; filename: string }> {
  const q = await loadVisibleQuotation(id, user);
  if (q.status === 'DRAFT') throw invalidState('Drafts have no PDF yet. Use Preview, or issue the quotation.');
  let pdf = q.pdfKey ? await storage.read(q.pdfKey) : null;
  if (!pdf) pdf = await generatePdf(id, user.id, ip);
  await audit.write({ actorId: user.id, action: 'quotation.pdf_downloaded', entity: 'quotation', entityId: id, ip });
  return { pdf, filename: `${(q.quotationNumber ?? 'quotation').replace(/[^\w.-]+/g, '_')}.pdf` };
}

/** HTML of a saved quotation: issued ones from their snapshot, drafts priced live with the current version. */
export async function documentHtml(user: AuthUser, id: string, ip: string | null): Promise<string> {
  const q = await prisma.quotation.findUnique({ where: { id }, include: { templateVersion: true, items: { orderBy: { lineNo: 'asc' } } } });
  if (!q || (!canViewAll(user) && q.createdById !== user.id)) throw notFound('Quotation');
  if (q.status !== 'DRAFT' && q.templateVersion && q.renderSnapshot) return renderQuotationHtml(q.templateVersion, q.renderSnapshot as unknown as RenderData, { draft: false });
  const version = await prisma.templateVersion.findFirst({ where: { templateId: q.templateId, status: 'PUBLISHED' } });
  if (!version) throw new AppError('CONFIGURATION_MISSING', 'This template has no published version.');
  const items = q.items.map((it) => ({ productId: it.productId, quantity: it.quantity.toString(), ...(it.priceOverridden ? { listPrice: it.listPrice.toFixed(2), unitPrice: it.unitPrice.toFixed(2), discountPercent: it.discountPercent.toFixed(2) } : {}) }));
  const priced = await priceLines(prisma, user, q.templateId, items, ip, { requireLines: false });
  const data = await buildRenderData(prisma, q, 'DRAFT', priced);
  return renderQuotationHtml(version, data, { draft: true });
}

export async function reviseQuotation(user: AuthUser, id: string, ip: string | null) {
  const q = await loadVisibleQuotation(id, user);
  if (q.status !== 'ISSUED') throw invalidState('Only an issued (current) quotation can be revised.');
  const open = await prisma.quotation.findFirst({ where: { revisionOfId: id } });
  if (open) {
    if (open.status === 'DRAFT') return { quotation: open, existing: true };
    throw invalidState('This quotation already has a revision.');
  }
  const quotation = await prisma.$transaction(async (tx) => {
    const created = await tx.quotation.create({
      data: {
        customerId: q.customerId,
        contactId: q.contactId,
        templateId: q.templateId,
        subject: q.subject,
        reference: q.reference,
        customerInquiry: q.customerInquiry,
        quotationDate: todayIst(),
        deliveryTerms: q.deliveryTerms,
        paymentTerms: q.paymentTerms,
        priceValidityDays: q.priceValidityDays,
        additionalNotes: q.additionalNotes,
        senderUserId: user.id,
        revisionOfId: q.id,
        revisionNo: q.revisionNo + 1,
        rootId: q.rootId ?? q.id,
        createdById: user.id,
        updatedById: user.id,
        subtotal: q.subtotal,
        discountTotal: q.discountTotal,
        taxableTotal: q.taxableTotal,
        gstTotal: q.gstTotal,
        freightTotal: q.freightTotal,
        roundOff: q.roundOff,
        grandTotal: q.grandTotal,
        items: {
          create: q.items.map(({ id: _i, quotationId: _q, ruleSnapshot, ...rest }) => ({ ...rest, ruleSnapshot: ruleSnapshot as object })),
        },
      },
    });
    await audit.tx(tx, { actorId: user.id, action: 'quotation.revision_created', entity: 'quotation', entityId: created.id, after: { revisionOf: q.id, revisionOfNumber: q.quotationNumber, revisionNo: created.revisionNo }, ip });
    return created;
  });
  return { quotation, existing: false };
}

export async function cancelQuotation(user: AuthUser, id: string, reason: string, ip: string | null) {
  const q = await loadVisibleQuotation(id, user);
  if (q.status !== 'ISSUED') throw invalidState('Only an issued quotation can be cancelled.');
  await prisma.$transaction(async (tx) => {
    const res = await tx.quotation.updateMany({ where: { id, status: 'ISSUED' }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledById: user.id, cancelReason: reason, updatedById: user.id } });
    if (res.count !== 1) throw invalidState('This quotation changed in the meantime.');
    await audit.tx(tx, { actorId: user.id, action: 'quotation.cancelled', entity: 'quotation', entityId: id, before: { status: 'ISSUED' }, after: { status: 'CANCELLED' }, metadata: { reason }, ip });
  });
}
