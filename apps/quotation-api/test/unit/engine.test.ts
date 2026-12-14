import { describe, expect, it } from 'vitest';
import { calculateLine, calculateQuotation, type RuleParams } from '../../src/pricing/engine';

const rule = (over: Partial<RuleParams> = {}): RuleParams => ({
  id: 'r1',
  name: 'Test',
  basePrice: 'UNIT_PRICE',
  priceBasis: 'PER_PACK',
  discountMode: 'PERCENT',
  maxDiscountPercent: '10',
  gstMode: 'EXCLUSIVE',
  gstRate: '18',
  freightMode: 'NOT_APPLICABLE',
  freightValue: null,
  freightGstApplicable: false,
  unitScale: 2,
  roundingRule: 'HALF_UP',
  roundGrandTotal: false,
  clientApproved: false,
  ...over,
});
const line = (over: Partial<Parameters<typeof calculateLine>[0]> = {}) => ({ quantity: '4', packageSize: '20', listPrice: '1000', unitPrice: '900', discountPercent: '0', rule: rule(), ...over });

describe('pricing engine', () => {
  it('computes an exclusive-GST line per pack', () => {
    const r = calculateLine(line());
    expect(r).toMatchObject({ grossAmount: '3600.00', discountAmount: '0.00', taxableAmount: '3600.00', gstAmount: '648.00', lineTotal: '4248.00' });
  });

  it('rounds the per-unit discount before multiplying', () => {
    const r = calculateLine(line({ quantity: '1', unitPrice: '450.50', discountPercent: '5' }));
    expect(r).toMatchObject({ discountPerUnit: '22.53', landingPrice: '427.97', taxableAmount: '427.97', gstAmount: '77.03', lineTotal: '505.00' });
  });

  it('prices per unit of measure when the rule says so', () => {
    const r = calculateLine(line({ quantity: '2', unitPrice: '50', rule: rule({ priceBasis: 'PER_UOM' }) }));
    expect(r.quantityBasis).toBe('40');
    expect(r.grossAmount).toBe('2000.00');
  });

  it('uses the list price as base when configured', () => {
    expect(calculateLine(line({ rule: rule({ basePrice: 'LIST_PRICE' }) })).grossAmount).toBe('4000.00');
  });

  it('backs GST out of inclusive prices without losing a paisa', () => {
    const r = calculateLine(line({ quantity: '1', unitPrice: '1180', rule: rule({ gstMode: 'INCLUSIVE' }) }));
    expect(r.taxableAmount).toBe('1000.00');
    expect(r.gstAmount).toBe('180.00');
    expect(r.lineTotal).toBe('1180.00');
  });

  it('ignores a discount when the rule allows none', () => {
    expect(calculateLine(line({ discountPercent: '5', rule: rule({ discountMode: 'NONE' }) })).discountAmount).toBe('0.00');
  });

  it('charges fixed freight once per quotation per rule, with GST when applicable', () => {
    const fr = rule({ freightMode: 'FIXED_PER_QUOTATION', freightValue: '500', freightGstApplicable: true });
    const res = calculateQuotation([line({ rule: fr }), line({ quantity: '1', rule: fr })]);
    expect(res.totals.freightTotal).toBe('500.00');
    // GST: 648 + 162 on goods + 90 on freight
    expect(res.totals.gstTotal).toBe('900.00');
    expect(res.totals.grandTotal).toBe('5900.00');
  });

  it('notes freight modes without an amount', () => {
    expect(calculateQuotation([line({ rule: rule({ freightMode: 'EXTRA_AT_ACTUALS' }) })]).freightNotes).toEqual(['EXTRA_AT_ACTUALS']);
  });

  it('rounds the grand total only when a rule asks, and reports the round-off', () => {
    const res = calculateQuotation([line({ quantity: '1', unitPrice: '450.50', discountPercent: '5', rule: rule({ roundGrandTotal: true }) }), line({ quantity: '1', unitPrice: '10.10' })]);
    // 505.00 + (10.10 + 1.82) = 516.92 -> 517
    expect(res.totals.grandTotal).toBe('517.00');
    expect(res.totals.roundOff).toBe('0.08');
  });

  it('marks the result provisional while any rule is not client-approved', () => {
    expect(calculateQuotation([line()]).rulesApproved).toBe(false);
    expect(calculateQuotation([line({ rule: rule({ clientApproved: true }) })]).rulesApproved).toBe(true);
  });

  it('returns zero totals for an empty draft', () => {
    expect(calculateQuotation([]).totals.grandTotal).toBe('0.00');
  });
});
