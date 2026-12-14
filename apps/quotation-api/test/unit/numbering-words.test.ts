import { describe, expect, it } from 'vitest';
import { formatNumber, periodKey, revisionNumber, sequenceKey } from '../../src/numbering';
import { rupeesInWords } from '../../src/templates/words';
import { SETTINGS } from '../../src/settings';

const cfg = { pattern: '{ENG}{CMP}{YY}{MM}{DD}{SEQ}', sequencePadding: 2, resetPolicy: 'DAILY' as const, companyCode: 'NB', revisionMode: 'SUFFIX' as const, revisionSuffix: '-R{REV}', confirmed: false };
// 2026-12-13 20:00 UTC is 2026-12-14 01:30 in India.
const lateUtc = new Date('2026-12-13T20:00:00Z');

describe('quotation numbering', () => {
  it('formats with the IST calendar date', () => {
    expect(formatNumber(cfg, 'RK', lateUtc, 7)).toBe('RKNB26121407');
    expect(periodKey('DAILY', lateUtc)).toBe('2026-12-14');
    expect(periodKey('MONTHLY', lateUtc)).toBe('2026-12');
  });

  it('separates sequences by engineer and period', () => {
    expect(sequenceKey(cfg, 'RK', lateUtc)).not.toBe(sequenceKey(cfg, 'AB', lateUtc));
    expect(sequenceKey(cfg, 'RK', lateUtc)).not.toBe(sequenceKey(cfg, 'RK', new Date('2026-12-15T06:00:00Z')));
  });

  it('appends the configured revision suffix', () => {
    expect(revisionNumber(cfg, 'RKNB26121407', 2)).toBe('RKNB26121407-R2');
  });

  it('rejects patterns that could repeat numbers', () => {
    expect(SETTINGS.numbering.safeParse({ ...cfg, pattern: '{ENG}{YY}' }).success).toBe(false);
    expect(SETTINGS.numbering.safeParse({ ...cfg, pattern: '{ENG}{SEQ}' }).success).toBe(false); // daily reset needs the date
    expect(SETTINGS.numbering.safeParse({ ...cfg, pattern: '{ENG}{SEQ}', resetPolicy: 'NEVER' }).success).toBe(true);
  });
});

describe('amount in words', () => {
  it('uses the Indian system', () => {
    expect(rupeesInWords('1234567.50')).toMatch(/Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven/i);
    expect(rupeesInWords('1234567.50')).toMatch(/Fifty Paise/i);
    expect(rupeesInWords('0.00')).toMatch(/Zero/i);
  });
});
