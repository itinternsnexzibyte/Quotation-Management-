import { z } from 'zod';
import { commonEnvShape, envBool, loadDotEnv, parseEnv } from '@nexzi/server-core';

loadDotEnv();

/**
 * Supports Render/Atlas setups that provide `MONGODB_URL` + `MONGODB_DB` (or `MONGO_DB`)
 * instead of `DATABASE_URL`, and normalises MongoDB options for Prisma (`tls=true`, db name in path).
 */
function normalizeMongoUrl(raw: string, dbName: string): string {
  const trimmed = raw.trim();
  if (!/^mongodb(\+srv)?:\/\//i.test(trimmed)) return trimmed;
  const qIndex = trimmed.indexOf('?');
  const base = qIndex === -1 ? trimmed : trimmed.slice(0, qIndex);
  const query = qIndex === -1 ? '' : trimmed.slice(qIndex + 1);

  const schemeEnd = base.indexOf('://') + 3;
  const slashAfterHost = base.indexOf('/', schemeEnd);
  let normalizedBase = base;
  if (slashAfterHost === -1) {
    normalizedBase = `${base}/${dbName}`;
  } else if (slashAfterHost === base.length - 1) {
    normalizedBase = `${base}${dbName}`;
  }

  const params = new URLSearchParams(query);
  if (params.has('ssl')) {
    const ssl = params.get('ssl');
    params.delete('ssl');
    if (ssl && !params.has('tls')) params.set('tls', ssl);
  }
  params.delete('compressors');
  const normalizedQuery = params.toString();
  return normalizedQuery ? `${normalizedBase}?${normalizedQuery}` : normalizedBase;
}

if (!process.env.DATABASE_URL) {
  const mongoUrl = process.env.MONGODB_URL || process.env.MONGO_URL;
  if (mongoUrl) {
    const dbName = (process.env.MONGODB_DB || process.env.MONGO_DB || 'quotation_management').trim();
    process.env.DATABASE_URL = normalizeMongoUrl(mongoUrl, dbName);
  }
} else if (/^mongodb(\+srv)?:\/\//i.test(process.env.DATABASE_URL.trim())) {
  const dbName = (process.env.MONGODB_DB || process.env.MONGO_DB || 'quotation_management').trim();
  process.env.DATABASE_URL = normalizeMongoUrl(process.env.DATABASE_URL, dbName);
}

if (!process.env.ALLOWED_ORIGINS) {
  const fallbackOrigins = process.env.CORS_ORIGINS || process.env.FRONTEND_URL;
  if (fallbackOrigins) process.env.ALLOWED_ORIGINS = fallbackOrigins;
}

if (!process.env.COOKIE_SECURE && (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production')) {
  process.env.COOKIE_SECURE = 'true';
}

export const config = parseEnv({
  ...commonEnvShape,
  PORT: z.coerce.number().int().positive().default(4101),
  VIEWER_ROLE_ENABLED: envBool,
  BLOCK_MOBILE_PRICING: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((v) => v === 'true' || v === '1'),
});

export const COOKIE_NAME = config.COOKIE_SECURE ? '__Host-quotation_session' : 'quotation_session';
