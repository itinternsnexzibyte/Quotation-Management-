import { passwordSchema } from '@nexzi/server-core';
import type { Logger } from 'pino';
import { createUser, ensureRoles } from './bootstrap';
import { prisma } from './db';
import { ensureSampleData } from './sample-data';
import { DEFAULTS } from './settings';
import { DEFAULT_TEMPLATES } from './templates/defaults';

/**
 * Ensures Castrol and Tegutec templates exist with the official S R ENGINEERS layout.
 * Also upgrades any earlier provisional starter versions in-place so existing deployments
 * immediately generate S R ENGINEERS PDFs without the provisional watermark.
 */
export async function ensureTemplates() {
  for (const t of DEFAULT_TEMPLATES) {
    const existing = await prisma.quotationTemplate.findUnique({
      where: { code: t.code },
      include: { versions: { orderBy: { version: 'asc' } } },
    });
    if (!existing) {
      await prisma.quotationTemplate.create({
        data: {
          code: t.code,
          name: t.name,
          description: t.description,
          versions: {
            create: {
              version: 1,
              status: 'PUBLISHED',
              clientApproved: true,
              approvedAt: new Date(),
              publishedAt: new Date(),
              layoutHtml: t.layoutHtml,
              styles: t.styles,
              fixedContent: t.fixedContent,
              notes: 'Official S R ENGINEERS quotation format.',
            },
          },
        },
      });
      continue;
    }

    // Upgrade older provisional starter version 1 to the S R ENGINEERS format automatically.
    const v1 = existing.versions.find((v) => v.version === 1);
    if (v1 && (!v1.clientApproved || (v1.notes ?? '').includes('Provisional starter layout'))) {
      await prisma.templateVersion.update({
        where: { id: v1.id },
        data: {
          clientApproved: true,
          approvedAt: v1.approvedAt ?? new Date(),
          layoutHtml: t.layoutHtml,
          styles: t.styles,
          fixedContent: t.fixedContent,
          notes: 'Official S R ENGINEERS quotation format.',
        },
      });
    }
  }
}

async function ensureCompanySetting() {
  const existing = await prisma.setting.findUnique({ where: { key: 'company' } });
  const val = (existing?.value ?? {}) as { name?: string };
  if (!existing || !val.name || val.name.startsWith('DEMO')) {
    await prisma.setting.upsert({
      where: { key: 'company' },
      create: { key: 'company', value: DEFAULTS.company as object },
      update: { value: DEFAULTS.company as object },
    });
  }
}

let preparation: Promise<void> | undefined;

export function prepareDatabase(logger: Logger): Promise<void> {
  if (!preparation) {
    preparation = (async () => {
      await ensureRoles();
      await ensureTemplates();
      await ensureCompanySetting();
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
          await createUser(sampleEmail, 'Admin', 'ADMIN', 'DevAdmin-2026q', false);
          logger.info({ email: sampleEmail }, 'Sample Administrator account created');
        } else if (existingSample.name !== 'Admin') {
          await prisma.user.update({ where: { id: existingSample.id }, data: { name: 'Admin' } });
        }
      }

      // Populate full S R ENGINEERS sample dataset across all pages when database is empty.
      await ensureSampleData(logger);
    })();
  }
  return preparation;
}
