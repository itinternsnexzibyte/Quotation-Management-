import { AppError } from '@nexzi/server-core';
import type { Tx } from './db';
import { getSetting, type SettingValue } from './settings';

type Numbering = SettingValue<'numbering'>;

/** Calendar parts of a date in Indian Standard Time (quotations are dated in the business's time zone). */
export function istParts(d: Date) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const yyyy = String(ist.getUTCFullYear());
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return { yyyy, yy: yyyy.slice(2), mm, dd };
}

export function periodKey(policy: Numbering['resetPolicy'], d: Date): string {
  const p = istParts(d);
  return { DAILY: `${p.yyyy}-${p.mm}-${p.dd}`, MONTHLY: `${p.yyyy}-${p.mm}`, YEARLY: p.yyyy, NEVER: 'ALL' }[policy];
}

/**
 * The sequence key: the numbering period plus the pattern with engineer and company code filled in.
 * Numbers that could collide always share a key, so one locked counter row guarantees uniqueness.
 */
export function sequenceKey(cfg: Numbering, engineerCode: string, d: Date): string {
  const owner = cfg.pattern.replaceAll('{ENG}', engineerCode).replaceAll('{CMP}', cfg.companyCode);
  return `${periodKey(cfg.resetPolicy, d)}|${owner}`;
}

export function formatNumber(cfg: Numbering, engineerCode: string, d: Date, seq: number): string {
  const p = istParts(d);
  return cfg.pattern
    .replaceAll('{ENG}', engineerCode)
    .replaceAll('{CMP}', cfg.companyCode)
    .replaceAll('{YYYY}', p.yyyy)
    .replaceAll('{YY}', p.yy)
    .replaceAll('{MM}', p.mm)
    .replaceAll('{DD}', p.dd)
    .replaceAll('{SEQ}', String(seq).padStart(cfg.sequencePadding, '0'));
}

export function revisionNumber(cfg: Numbering, baseNumber: string, revisionNo: number): string {
  return baseNumber + cfg.revisionSuffix.replaceAll('{REV}', String(revisionNo));
}

/**
 * Allocates the next number inside the caller's transaction. The upsert takes a row lock on the
 * sequence row, so concurrent issues serialise on it and can never receive the same value; the
 * unique index on quotations.quotationNumber is a second line of defence.
 */
export async function allocateQuotationNumber(tx: Tx, engineerCode: string | null, at: Date): Promise<{ number: string; sequence: number; key: string }> {
  const cfg = await getSetting('numbering', tx);
  if (cfg.pattern.includes('{ENG}') && !engineerCode) {
    throw new AppError('CONFIGURATION_MISSING', 'Your engineer code is not set, so a quotation number cannot be issued. Ask an administrator to add it in Users.');
  }
  if (cfg.pattern.includes('{CMP}') && !cfg.companyCode) {
    throw new AppError('CONFIGURATION_MISSING', 'The company code for quotation numbers is not set. An administrator can add it in Settings → Numbering.');
  }
  const key = sequenceKey(cfg, engineerCode ?? '', at);
  const rows = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "quotation_sequences" ("seqKey", "lastNumber", "updatedAt") VALUES (${key}, 1, now())
    ON CONFLICT ("seqKey") DO UPDATE SET "lastNumber" = "quotation_sequences"."lastNumber" + 1, "updatedAt" = now()
    RETURNING "lastNumber"`;
  const sequence = Number(rows[0].lastNumber);
  return { number: formatNumber(cfg, engineerCode ?? '', at, sequence), sequence, key };
}

/**
 * Next customer code (e.g. CUS00001), generated with the same locked-counter technique. Codes already
 * taken (for example by imported customers) are skipped, so the generated code is always free.
 */
export async function allocateCustomerCode(tx: Tx): Promise<string> {
  const d = await getSetting('quotationDefaults', tx);
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const rows = await tx.$queryRaw<{ lastNumber: number }[]>`
      INSERT INTO "code_counters" ("name", "lastNumber") VALUES ('customer', 1)
      ON CONFLICT ("name") DO UPDATE SET "lastNumber" = "code_counters"."lastNumber" + 1
      RETURNING "lastNumber"`;
    const code = `${d.customerCodePrefix}${String(Number(rows[0].lastNumber)).padStart(d.customerCodePadding, '0')}`;
    if (!(await tx.customer.findUnique({ where: { customerCode: code }, select: { id: true } }))) return code;
  }
  throw new AppError('CONFLICT', 'Could not find a free customer code. Check the customer code prefix in Settings.');
}
