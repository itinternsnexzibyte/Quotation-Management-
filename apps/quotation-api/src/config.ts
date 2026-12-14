import { z } from 'zod';
import { commonEnvShape, envBool, loadDotEnv, parseEnv } from '@nexzi/server-core';

loadDotEnv();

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
