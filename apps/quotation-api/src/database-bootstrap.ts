import { passwordSchema } from '@nexzi/server-core';
import type { Logger } from 'pino';
import { createUser, ensureRoles } from './bootstrap';
import { prisma } from './db';
import { DEFAULT_TEMPLATES } from './templates/defaults';

/**
 * Creates the Castrol and Tegutec template records with a PROVISIONAL first version when they do not
 * exist. Version 1 is published so the workflow can be exercised, but it is never client-approved:
 * every rendering carries the provisional watermark until an approved version replaces it.
 */
export async function ensureTemplates() {
  for (const t of DEFAULT_TEMPLATES) {
    const existing = await prisma.quotationTemplate.findUnique({ where: { code: t.code } });
    if (existing) continue;
    await prisma.quotationTemplate.create({
      data: {
        code: t.code,
        name: t.name,
        description: t.description,
        versions: {
          create: {
            version: 1,
            status: 'PUBLISHED',
            publishedAt: new Date(),
            layoutHtml: t.layoutHtml,
            styles: t.styles,
            fixedContent: t.fixedContent,
            notes: 'Provisional starter layout created by the system. Replace with the client-approved format.',
          },
        },
      },
    });
  }
}

let preparation: Promise<void> | undefined;

export function prepareDatabase(logger: Logger): Promise<void> {
  if (!preparation) {
    preparation = (async () => {
      await ensureRoles();
      await ensureTemplates();
      const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
      if (email) {
        const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? '';
        if (!passwordSchema.safeParse(password).success) {
          logger.error('BOOTSTRAP_ADMIN_PASSWORD is missing or too weak — first Administrator not created');
        } else {
          const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
          if (!existing) {
            // The bootstrap password is temporary: it must be changed at first sign-in.
            await createUser(email, process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Administrator', 'ADMIN', password, true);
            logger.info({ email }, 'First Administrator created (password change required at first sign-in)');
          }
        }
      }

      // Sample admin login for demo/preview deployments (disable with ENABLE_SAMPLE_LOGIN=false).
      if (process.env.ENABLE_SAMPLE_LOGIN !== 'false') {
        const sampleEmail = 'admin@quotation.local';
        const existingSample = await prisma.user.findFirst({ where: { email: { equals: sampleEmail, mode: 'insensitive' } } });
        if (!existingSample) {
          await createUser(sampleEmail, 'Sample Admin', 'ADMIN', 'DevAdmin-2026q', false);
          logger.info({ email: sampleEmail }, 'Sample Administrator account created');
        }
      }
    })();
  }
  return preparation;
}

