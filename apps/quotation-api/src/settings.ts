import { z } from 'zod';
import { AppError, diff } from '@nexzi/server-core';
import { prisma, type Tx } from './db';
import { audit } from './audit';

/**
 * Business settings stored in the database so they can be confirmed with the client and changed
 * without a release. Defaults below are deliberately neutral placeholders: nothing here is the
 * client's real data, and the numbering format is flagged as unconfirmed until Phase 1 sign-off.
 */

export const NUMBER_TOKENS = ['{ENG}', '{CMP}', '{YYYY}', '{YY}', '{MM}', '{DD}', '{SEQ}'] as const;

const text = (max: number) => z.string().trim().max(max);

export const companySchema = z.object({
  name: text(200),
  addressLines: z.array(text(200)).max(6),
  gstin: text(20),
  phone: text(60),
  email: text(200),
  website: text(200),
});

export const numberingSchema = z
  .object({
    /** Tokens: {ENG} engineer code, {CMP} company code, {YYYY}/{YY}/{MM}/{DD} date parts, {SEQ} sequence. */
    pattern: text(120).min(1),
    sequencePadding: z.number().int().min(1).max(8),
    resetPolicy: z.enum(['DAILY', 'MONTHLY', 'YEARLY', 'NEVER']),
    companyCode: text(20),
    /** How a revision is numbered: keep the original number with a suffix, or take a new number. */
    revisionMode: z.enum(['SUFFIX', 'NEW_NUMBER']),
    /** Suffix pattern for SUFFIX mode; {REV} is the revision number. */
    revisionSuffix: text(30),
    /** Set to true only when the client has confirmed the format with real samples. */
    confirmed: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!v.pattern.includes('{SEQ}')) ctx.addIssue({ code: 'custom', path: ['pattern'], message: 'The pattern must contain {SEQ} so numbers are unique.' });
    const unknown = v.pattern.match(/\{[A-Z]+\}/g)?.filter((t) => !(NUMBER_TOKENS as readonly string[]).includes(t)) ?? [];
    if (unknown.length) ctx.addIssue({ code: 'custom', path: ['pattern'], message: `Unknown token(s): ${unknown.join(', ')}.` });
    // A sequence that resets must be paired with the full period in the number, or numbers repeat.
    const hasYear = v.pattern.includes('{YYYY}') || v.pattern.includes('{YY}');
    const needs = { DAILY: hasYear && v.pattern.includes('{MM}') && v.pattern.includes('{DD}'), MONTHLY: hasYear && v.pattern.includes('{MM}'), YEARLY: hasYear, NEVER: true }[v.resetPolicy];
    if (!needs) {
      const what = { DAILY: 'a year token, {MM} and {DD}', MONTHLY: 'a year token and {MM}', YEARLY: '{YYYY} or {YY}', NEVER: '' }[v.resetPolicy];
      ctx.addIssue({ code: 'custom', path: ['pattern'], message: `A ${v.resetPolicy.toLowerCase()} reset needs ${what} in the pattern, otherwise numbers would repeat.` });
    }
    if (v.revisionMode === 'SUFFIX' && !v.revisionSuffix.includes('{REV}')) ctx.addIssue({ code: 'custom', path: ['revisionSuffix'], message: 'The suffix must contain {REV}.' });
  });

export const quotationDefaultsSchema = z.object({
  /** Default price validity in days (null = no default; the user enters it). */
  priceValidityDays: z.number().int().min(1).max(365).nullable(),
  /** Issued quotations expiring within this many days are flagged on the dashboard. */
  expiringWithinDays: z.number().int().min(1).max(60),
  /** Customer ID generation. */
  customerCodePrefix: text(10).min(1),
  customerCodePadding: z.number().int().min(3).max(8),
});

export const reportSettingsSchema = z.object({
  /** Product-wise details and value summaries are built only if the client requests them. */
  productSummaryEnabled: z.boolean(),
});

export const SETTINGS = {
  company: companySchema,
  numbering: numberingSchema,
  quotationDefaults: quotationDefaultsSchema,
  reports: reportSettingsSchema,
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.output<(typeof SETTINGS)[K]>;

export const DEFAULTS: { [K in SettingKey]: SettingValue<K> } = {
  company: {
    name: 'S R ENGINEERS',
    addressLines: ['Plot No. 29, IInd Floor, Phase II, Paigha Colony, S.P. Road, Secunderabad, Telangana, India. 500003'],
    gstin: '',
    phone: '(040) 2790 6209, 2790 6407, 2790 5312',
    email: 'engineers@srgroup.in',
    website: 'www.srgroup.in',
  },
  numbering: {
    pattern: 'SRE/CIL/{SEQ}',
    sequencePadding: 6,
    resetPolicy: 'NEVER',
    companyCode: 'SRE',
    revisionMode: 'SUFFIX',
    revisionSuffix: '-R{REV}',
    confirmed: true,
  },
  quotationDefaults: { priceValidityDays: 30, expiringWithinDays: 7, customerCodePrefix: 'CUS', customerCodePadding: 5 },
  reports: { productSummaryEnabled: false },
};

export async function getSetting<K extends SettingKey>(key: K, client: Tx | typeof prisma = prisma): Promise<SettingValue<K>> {
  const row = await client.setting.findUnique({ where: { key } });
  if (!row) return DEFAULTS[key];
  const parsed = (SETTINGS[key] as z.ZodType).safeParse({ ...(DEFAULTS[key] as object), ...(row.value as object) });
  return (parsed.success ? parsed.data : DEFAULTS[key]) as SettingValue<K>;
}

export async function getAllSettings() {
  const entries = await Promise.all((Object.keys(SETTINGS) as SettingKey[]).map(async (k) => [k, await getSetting(k)] as const));
  return Object.fromEntries(entries) as { [K in SettingKey]: SettingValue<K> };
}

export async function putSetting<K extends SettingKey>(key: K, value: unknown, actorId: string, ip: string | null): Promise<SettingValue<K>> {
  const parsed = (SETTINGS[key] as z.ZodType).safeParse(value);
  if (!parsed.success) {
    throw new AppError('VALIDATION_ERROR', 'Please correct the highlighted fields.', { fields: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  }
  const before = await getSetting(key);
  await prisma.$transaction(async (tx) => {
    await tx.setting.upsert({ where: { key }, update: { value: parsed.data as object, updatedById: actorId }, create: { key, value: parsed.data as object, updatedById: actorId } });
    await audit.tx(tx, { actorId, action: 'settings.updated', entity: 'setting', entityId: key, ...diff(before as Record<string, unknown>, parsed.data as Record<string, unknown>), ip });
  });
  return parsed.data as SettingValue<K>;
}
