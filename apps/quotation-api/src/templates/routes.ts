import { z } from 'zod';
import { AppError, idParam, invalidState, notFound, type ApiRegistry } from '@nexzi/server-core';
import { prisma } from '../db';
import { audit } from '../audit';
import { getSetting } from '../settings';
import { PLACEHOLDER_REFERENCE } from './defaults';
import { renderQuotationHtml, renderQuotationPdf, sampleRenderData, type RenderData } from './render';

const versionParams = z.object({ id: z.string().uuid(), versionId: z.string().uuid() });

const versionBody = z.object({
  layoutHtml: z.string().min(20, 'The layout is empty.').max(200_000),
  styles: z.string().max(100_000),
  fixedContent: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'Block names use letters, digits and underscores.'), z.string().max(20_000)).refine((o) => Object.keys(o).length <= 40, 'At most 40 fixed blocks.'),
  notes: z.string().trim().max(1000).nullish(),
});

const versionOut = (v: { id: string; version: number; status: string; clientApproved: boolean; approvedAt: Date | null; createdAt: Date; publishedAt: Date | null; notes: string | null; assets: unknown }) => ({
  id: v.id,
  version: v.version,
  status: v.status,
  clientApproved: v.clientApproved,
  approvedAt: v.approvedAt,
  createdAt: v.createdAt,
  publishedAt: v.publishedAt,
  notes: v.notes,
  hasLogo: Boolean((v.assets as Record<string, string> | null)?.logo),
});

async function sampleFor(templateId: string): Promise<RenderData> {
  // Prefer a real issued quotation of this template (its own frozen data); otherwise clearly fake data.
  const recent = await prisma.quotation.findFirst({ where: { templateId, status: { in: ['ISSUED', 'SUPERSEDED'] } }, orderBy: { issuedAt: 'desc' }, select: { renderSnapshot: true } });
  if (recent?.renderSnapshot) return recent.renderSnapshot as unknown as RenderData;
  return sampleRenderData(await getSetting('company'));
}

export function registerTemplateRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/templates',
    tag: 'Templates',
    summary: 'Quotation templates with their versions',
    permission: ['templates.manage', 'quotations.create'],
    handler: async ({ user }) => {
      const rows = await prisma.quotationTemplate.findMany({ include: { versions: { orderBy: { version: 'desc' } }, _count: { select: { quotations: true } } }, orderBy: { name: 'asc' } });
      const admin = user.permissions.has('templates.manage');
      return rows.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        description: t.description,
        active: t.active,
        quotationCount: t._count.quotations,
        published: t.versions.find((v) => v.status === 'PUBLISHED') ? versionOut(t.versions.find((v) => v.status === 'PUBLISHED')!) : null,
        versions: admin ? t.versions.map(versionOut) : undefined,
      }));
    },
  });

  r.add({
    method: 'get',
    path: '/templates/placeholders',
    tag: 'Templates',
    summary: 'Placeholders and helpers available to template layouts',
    permission: 'templates.manage',
    handler: async () => PLACEHOLDER_REFERENCE,
  });

  r.add({
    method: 'put',
    path: '/templates/:id',
    tag: 'Templates',
    summary: 'Update template name, description or active flag',
    permission: 'templates.manage',
    params: idParam,
    body: z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().trim().max(500).nullish(), active: z.boolean().optional() }),
    handler: async ({ params, body, user, ip }) => {
      const before = await prisma.quotationTemplate.findUnique({ where: { id: params.id } });
      if (!before) throw notFound('Template');
      const updated = await prisma.quotationTemplate.update({ where: { id: params.id }, data: { ...body, updatedById: user.id } });
      await audit.write({ actorId: user.id, action: 'template.updated', entity: 'template', entityId: params.id, before: { name: before.name, active: before.active, description: before.description }, after: { name: updated.name, active: updated.active, description: updated.description }, ip });
      return updated;
    },
  });

  r.add({
    method: 'get',
    path: '/templates/:id/versions/:versionId',
    tag: 'Templates',
    summary: 'A template version with its layout, styles and fixed wording',
    permission: 'templates.manage',
    params: versionParams,
    handler: async ({ params }) => {
      const v = await prisma.templateVersion.findUnique({ where: { id: params.versionId } });
      if (!v || v.templateId !== params.id) throw notFound('Template version');
      return { ...versionOut(v), layoutHtml: v.layoutHtml, styles: v.styles, fixedContent: v.fixedContent, logo: (v.assets as Record<string, string>)?.logo ?? null };
    },
  });

  r.add({
    method: 'post',
    path: '/templates/:id/versions',
    tag: 'Templates',
    summary: 'Start a new draft version (copied from the published or latest version)',
    permission: 'templates.manage',
    status: 201,
    params: idParam,
    handler: async ({ params, user, ip }) => {
      const t = await prisma.quotationTemplate.findUnique({ where: { id: params.id }, include: { versions: { orderBy: { version: 'desc' } } } });
      if (!t) throw notFound('Template');
      const existingDraft = t.versions.find((v) => v.status === 'DRAFT');
      if (existingDraft) throw invalidState(`Version ${existingDraft.version} is already a draft. Edit or publish it first.`);
      const base = t.versions.find((v) => v.status === 'PUBLISHED') ?? t.versions[0];
      if (!base) throw invalidState('This template has no version to copy.');
      const created = await prisma.templateVersion.create({
        data: { templateId: t.id, version: (t.versions[0]?.version ?? 0) + 1, layoutHtml: base.layoutHtml, styles: base.styles, fixedContent: base.fixedContent as object, assets: base.assets as object, createdById: user.id },
      });
      await audit.write({ actorId: user.id, action: 'template.version_created', entity: 'template', entityId: t.id, after: { version: created.version, copiedFrom: base.version }, ip });
      return versionOut(created);
    },
  });

  r.add({
    method: 'put',
    path: '/templates/:id/versions/:versionId',
    tag: 'Templates',
    summary: 'Edit a draft version (published versions are immutable)',
    permission: 'templates.manage',
    params: versionParams,
    body: versionBody,
    handler: async ({ params, body, user, ip }) => {
      const v = await prisma.templateVersion.findUnique({ where: { id: params.versionId } });
      if (!v || v.templateId !== params.id) throw notFound('Template version');
      if (v.status !== 'DRAFT') throw invalidState('Published and retired versions cannot be changed. Start a new version.');
      // Fail fast on a syntax error rather than at quotation time.
      renderQuotationHtml({ ...body, assets: v.assets, clientApproved: false }, await sampleFor(params.id), { draft: false });
      const updated = await prisma.templateVersion.update({ where: { id: v.id }, data: { layoutHtml: body.layoutHtml, styles: body.styles, fixedContent: body.fixedContent, notes: body.notes ?? null } });
      await audit.write({ actorId: user.id, action: 'template.version_edited', entity: 'template', entityId: params.id, metadata: { version: v.version, layoutLength: body.layoutHtml.length, fixedBlocks: Object.keys(body.fixedContent) }, ip });
      return versionOut(updated);
    },
  });

  r.add({
    method: 'post',
    path: '/templates/:id/versions/:versionId/logo',
    tag: 'Templates',
    summary: 'Upload the logo for a draft version (PNG or JPEG, embedded so rendering needs no network)',
    permission: 'templates.manage',
    params: versionParams,
    upload: { field: 'file', maxBytes: 1024 * 1024, extensions: ['png', 'jpg', 'jpeg'] },
    handler: async ({ params, file, user, ip }) => {
      const v = await prisma.templateVersion.findUnique({ where: { id: params.versionId } });
      if (!v || v.templateId !== params.id) throw notFound('Template version');
      if (v.status !== 'DRAFT') throw invalidState('Only a draft version can be changed.');
      const buf = file!.buffer;
      const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isPng && !isJpeg) throw new AppError('UNSUPPORTED_FILE', 'The file is not a valid PNG or JPEG image.');
      const logo = `data:image/${isPng ? 'png' : 'jpeg'};base64,${buf.toString('base64')}`;
      await prisma.templateVersion.update({ where: { id: v.id }, data: { assets: { ...((v.assets as object) ?? {}), logo } } });
      await audit.write({ actorId: user.id, action: 'template.logo_uploaded', entity: 'template', entityId: params.id, metadata: { version: v.version, size: buf.length }, ip });
      return { ok: true };
    },
  });

  r.add({
    method: 'post',
    path: '/templates/:id/versions/:versionId/publish',
    tag: 'Templates',
    summary: 'Publish a draft version; new quotations use it, issued ones keep their own version',
    permission: 'templates.manage',
    params: versionParams,
    handler: async ({ params, user, ip }) => {
      return prisma.$transaction(async (tx) => {
        const v = await tx.templateVersion.findUnique({ where: { id: params.versionId } });
        if (!v || v.templateId !== params.id) throw notFound('Template version');
        if (v.status !== 'DRAFT') throw invalidState('Only a draft version can be published.');
        await tx.templateVersion.updateMany({ where: { templateId: params.id, status: 'PUBLISHED' }, data: { status: 'RETIRED' } });
        const published = await tx.templateVersion.update({ where: { id: v.id }, data: { status: 'PUBLISHED', publishedAt: new Date(), publishedById: user.id } });
        await audit.tx(tx, { actorId: user.id, action: 'template.version_published', entity: 'template', entityId: params.id, after: { version: v.version }, ip });
        return versionOut(published);
      });
    },
  });

  r.add({
    method: 'post',
    path: '/templates/:id/versions/:versionId/client-approval',
    tag: 'Templates',
    summary: 'Record the client\'s written approval of a rendered sample (removes the provisional watermark)',
    permission: 'templates.manage',
    params: versionParams,
    body: z.object({ evidence: z.string().trim().min(10, 'Describe the written approval (who, when, reference) — at least 10 characters.').max(1000) }),
    handler: async ({ params, body, user, ip }) => {
      const v = await prisma.templateVersion.findUnique({ where: { id: params.versionId } });
      if (!v || v.templateId !== params.id) throw notFound('Template version');
      if (v.clientApproved) throw invalidState('This version is already marked as client-approved.');
      if (v.status === 'RETIRED') throw invalidState('A retired version cannot be approved.');
      // The only change allowed on a published version: approval is recorded once, never undone silently.
      const updated = await prisma.templateVersion.update({ where: { id: v.id }, data: { clientApproved: true, approvedAt: new Date(), approvedById: user.id } });
      await audit.write({ actorId: user.id, action: 'template.client_approved', entity: 'template', entityId: params.id, after: { version: v.version }, metadata: { evidence: body.evidence }, ip });
      return versionOut(updated);
    },
  });

  r.add({
    method: 'get',
    path: '/templates/:id/versions/:versionId/preview',
    tag: 'Templates',
    summary: 'Render a version with the latest issued quotation of this template, or clearly fake sample data',
    permission: 'templates.manage',
    params: versionParams,
    query: z.object({ format: z.enum(['html', 'pdf']).default('html') }),
    produces: 'pdf',
    handler: async ({ res, params, query }) => {
      const v = await prisma.templateVersion.findUnique({ where: { id: params.versionId } });
      if (!v || v.templateId !== params.id) throw notFound('Template version');
      const data = await sampleFor(params.id);
      if (query.format === 'pdf') {
        const pdf = await renderQuotationPdf(v, data, { draft: false });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="template-v${v.version}-preview.pdf"`);
        res.end(pdf);
        return;
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'");
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.send(renderQuotationHtml(v, data, { draft: false }));
    },
  });
}
