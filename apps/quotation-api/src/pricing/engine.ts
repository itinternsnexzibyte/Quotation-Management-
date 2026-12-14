import { dec, money, roundTo, type Dec, type RoundingMode } from '@nexzi/server-core';

/**
 * Pure calculation engine. It never touches the database and never trusts client totals: callers
 * pass the approved (or authorised) prices and the rule that applies to each line, and receive
 * every derived figure. The order of operations is fixed per rule settings, which are data —
 * the client's confirmed rules are configured per product/template, never hard-coded here.
 *
 * Per line:
 *   base           = unit price or list price (rule.basePrice)
 *   discount/unit  = round(base × discount% / 100)                       (rule.unitScale, rule.roundingRule)
 *   landing price  = base − discount/unit
 *   quantity basis = quantity            (PER_PACK)  or  quantity × package size  (PER_UOM)
 *   gross          = round(base × basis, 2);  discount = round(discount/unit × basis, 2)
 *   amount         = gross − discount
 *   GST EXCLUSIVE  : taxable = amount;  gst = round(taxable × rate / 100, 2)
 *   GST INCLUSIVE  : taxable = round(amount × 100 / (100 + rate), 2);  gst = amount − taxable
 *   freight        : per rule.freightMode (per unit, % of taxable, or once per quotation per rule)
 *   line total     = taxable + gst + freight (+ GST on freight when the rule says so)
 */

export type BasePrice = 'UNIT_PRICE' | 'LIST_PRICE';
export type PriceBasis = 'PER_PACK' | 'PER_UOM';
export type DiscountMode = 'NONE' | 'PERCENT';
export type GstMode = 'EXCLUSIVE' | 'INCLUSIVE' | 'NOT_APPLICABLE';
export type FreightMode = 'NOT_APPLICABLE' | 'INCLUDED' | 'EXTRA_AT_ACTUALS' | 'FIXED_PER_QUOTATION' | 'PER_UNIT' | 'PERCENT_OF_TAXABLE';
export type RoundingRule = 'HALF_UP' | 'HALF_EVEN' | 'UP' | 'DOWN';

export interface RuleParams {
  id: string;
  name: string;
  basePrice: BasePrice;
  priceBasis: PriceBasis;
  discountMode: DiscountMode;
  maxDiscountPercent: string | null;
  gstMode: GstMode;
  gstRate: string;
  freightMode: FreightMode;
  freightValue: string | null;
  freightGstApplicable: boolean;
  unitScale: number;
  roundingRule: RoundingRule;
  roundGrandTotal: boolean;
  clientApproved: boolean;
}

export interface LineInput {
  quantity: string;
  packageSize: string;
  listPrice: string;
  unitPrice: string;
  discountPercent: string;
  rule: RuleParams;
}

export interface LineResult {
  listPrice: string;
  unitPrice: string;
  discountPercent: string;
  discountPerUnit: string;
  landingPrice: string;
  quantityBasis: string;
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  gstRate: string;
  gstAmount: string;
  freightAmount: string;
  freightGstAmount: string;
  lineTotal: string;
}

export interface Totals {
  subtotal: string;
  discountTotal: string;
  taxableTotal: string;
  gstTotal: string;
  freightTotal: string;
  roundOff: string;
  grandTotal: string;
}

export interface CalculationResult {
  lines: LineResult[];
  totals: Totals;
  /** Freight modes that produce no amount but must be stated on the document. */
  freightNotes: FreightMode[];
  /** False when any rule used has not yet been reconciled with the client's samples. */
  rulesApproved: boolean;
}

const mode = (r: RoundingRule): RoundingMode => r;
const r2 = (v: Dec, rule: RuleParams) => roundTo(v, 2, mode(rule.roundingRule));

export function calculateLine(input: LineInput): LineResult & { _freightFixed: Dec } {
  const { rule } = input;
  const quantity = dec(input.quantity);
  const base = dec(rule.basePrice === 'LIST_PRICE' ? input.listPrice : input.unitPrice);
  const pct = rule.discountMode === 'NONE' ? dec(0) : dec(input.discountPercent);
  const discountPerUnit = roundTo(base.mul(pct).div(100), rule.unitScale, mode(rule.roundingRule));
  const landing = base.sub(discountPerUnit);
  const basis = rule.priceBasis === 'PER_UOM' ? quantity.mul(dec(input.packageSize)) : quantity;
  const gross = r2(base.mul(basis), rule);
  const discount = r2(discountPerUnit.mul(basis), rule);
  const amount = gross.sub(discount);
  const rate = rule.gstMode === 'NOT_APPLICABLE' ? dec(0) : dec(rule.gstRate);

  let taxable: Dec;
  let gst: Dec;
  if (rule.gstMode === 'INCLUSIVE') {
    taxable = r2(amount.mul(100).div(dec(100).add(rate)), rule);
    gst = amount.sub(taxable);
  } else {
    taxable = amount;
    gst = r2(taxable.mul(rate).div(100), rule);
  }

  const fv = dec(rule.freightValue ?? 0);
  let freight = dec(0);
  if (rule.freightMode === 'PER_UNIT') freight = r2(fv.mul(quantity), rule);
  else if (rule.freightMode === 'PERCENT_OF_TAXABLE') freight = r2(taxable.mul(fv).div(100), rule);
  const freightGst = rule.freightGstApplicable && freight.gt(0) ? r2(freight.mul(rate).div(100), rule) : dec(0);

  return {
    listPrice: money(dec(input.listPrice)),
    unitPrice: money(dec(input.unitPrice)),
    discountPercent: money(pct),
    discountPerUnit: discountPerUnit.toFixed(rule.unitScale),
    landingPrice: landing.toFixed(Math.max(2, rule.unitScale)),
    quantityBasis: basis.toString(),
    grossAmount: money(gross),
    discountAmount: money(discount),
    taxableAmount: money(taxable),
    gstRate: money(rate),
    gstAmount: money(gst),
    freightAmount: money(freight),
    freightGstAmount: money(freightGst),
    lineTotal: money(taxable.add(gst).add(freight).add(freightGst)),
    _freightFixed: rule.freightMode === 'FIXED_PER_QUOTATION' ? fv : dec(0),
  };
}

export function calculateQuotation(lines: LineInput[]): CalculationResult {
  const results = lines.map(calculateLine);
  let subtotal = dec(0);
  let discountTotal = dec(0);
  let taxable = dec(0);
  let gst = dec(0);
  let freight = dec(0);
  const fixedFreightRules = new Map<string, { amount: Dec; rule: RuleParams }>();
  const notes = new Set<FreightMode>();

  results.forEach((r, i) => {
    const rule = lines[i].rule;
    subtotal = subtotal.add(r.grossAmount);
    discountTotal = discountTotal.add(r.discountAmount);
    taxable = taxable.add(r.taxableAmount);
    gst = gst.add(r.gstAmount).add(r.freightGstAmount);
    freight = freight.add(r.freightAmount);
    if (rule.freightMode === 'FIXED_PER_QUOTATION') fixedFreightRules.set(rule.id, { amount: r._freightFixed, rule });
    if (rule.freightMode === 'INCLUDED' || rule.freightMode === 'EXTRA_AT_ACTUALS') notes.add(rule.freightMode);
  });
  // A fixed freight charge applies once per quotation for each rule that defines one.
  for (const { amount, rule } of fixedFreightRules.values()) {
    freight = freight.add(amount);
    if (rule.freightGstApplicable && rule.gstMode !== 'NOT_APPLICABLE') gst = gst.add(r2(amount.mul(dec(rule.gstRate)).div(100), rule));
  }

  const raw = taxable.add(gst).add(freight);
  const roundingRule = lines.find((l) => l.rule.roundGrandTotal)?.rule;
  const grand = roundingRule ? roundTo(raw, 0, mode(roundingRule.roundingRule)) : raw;

  return {
    lines: results.map(({ _freightFixed: _f, ...rest }) => rest),
    totals: {
      subtotal: money(subtotal),
      discountTotal: money(discountTotal),
      taxableTotal: money(taxable),
      gstTotal: money(gst),
      freightTotal: money(freight),
      roundOff: money(grand.sub(raw)),
      grandTotal: money(grand),
    },
    freightNotes: [...notes],
    rulesApproved: lines.every((l) => l.rule.clientApproved),
  };
}
