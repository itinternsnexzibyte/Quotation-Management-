import { AuthService, createBaseApp, createLogger } from '@nexzi/server-core';
import { authStore } from './auth-store';
import { audit } from './audit';
import { config, COOKIE_NAME } from './config';
import { prisma } from './db';
import { registerUserRoutes } from './modules/users';
import { registerCustomerRoutes } from './modules/customers';
import { registerProductRoutes } from './modules/products';
import { registerPricingRuleRoutes } from './modules/pricing-rules';
import { registerDashboardRoutes, registerReportRoutes, registerSettingsRoutes } from './modules/insights';
import { registerQuotationRoutes } from './quotations/routes';
import { registerTemplateRoutes } from './templates/routes';
import { getSetting } from './settings';

export const logger = createLogger('quotation-api', config.LOG_LEVEL);

export function createApp() {
  const auth = new AuthService(
    authStore,
    {
      cookieName: COOKIE_NAME,
      cookieSecure: config.COOKIE_SECURE,
      idleTimeoutMinutes: config.SESSION_IDLE_MINUTES,
      absoluteTimeoutHours: config.SESSION_ABSOLUTE_HOURS,
      maxFailedAttempts: config.LOGIN_MAX_FAILED_ATTEMPTS,
      lockoutMinutes: config.LOGIN_LOCKOUT_MINUTES,
    },
    audit,
  );
  return createBaseApp({
    name: 'Quotation Management',
    version: '1.0.0',
    description:
      'REST API for the NexziByte Quotation Generation & Management application. All endpoints except /auth/login, /health and /ready require the session cookie; permissions are enforced on every request and every price is recalculated on the server.',
    logger,
    allowedOrigins: config.ALLOWED_ORIGINS,
    auth,
    cookieName: COOKIE_NAME,
    publicApiPrefix: config.PUBLIC_API_PREFIX,
    readiness: async () => {
      await prisma.$runCommandRaw({ ping: 1 });
    },
    loginRateLimit: config.NODE_ENV === 'test' ? { windowMs: 60_000, max: 1000 } : undefined,
    register: (r) => {
      registerUserRoutes(r);
      registerSettingsRoutes(r);
      registerCustomerRoutes(r);
      registerProductRoutes(r);
      registerPricingRuleRoutes(r);
      registerTemplateRoutes(r);
      registerQuotationRoutes(r);
      registerDashboardRoutes(r);
      registerReportRoutes(r);
    },
    meExtras: async (userId) => {
      const [u, numbering] = await Promise.all([prisma.user.findUnique({ where: { id: userId }, select: { engineerCode: true, designation: true, phone: true } }), getSetting('numbering')]);
      return { app: 'quotation', engineerCode: u?.engineerCode ?? null, designation: u?.designation ?? null, phone: u?.phone ?? null, numberingConfirmed: numbering.confirmed };
    },
  });
}
