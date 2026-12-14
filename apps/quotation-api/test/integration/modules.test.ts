import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/db';
import { login, quotationBody, resetDb, seedMasters, send, type Masters } from '../helpers';

let m: Masters;
beforeEach(async () => {
  const ids = await resetDb();
  m = await seedMasters(ids.admin.id);
});

describe('masters', () => {
  it('creates customers with generated codes, validates GSTIN and rejects duplicates', async () => {
    const admin = await login('admin@test.local');
    const bad = await send.post(admin, '/customers', { companyName: 'Acme Lubes', addressLine1: '12 Main Road', gstin: '12345' });
    expect(bad.status).toBe(400);
    const ok = await send.post(admin, '/customers', { companyName: 'Acme Lubes', addressLine1: '12 Main Road', gstin: '36AABCU9603R1ZM', contacts: [{ name: 'Ravi', isPrimary: true }] });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.customerCode).toMatch(/^CUS\d{5}$/);
    const dup = await send.post(admin, '/customers', { companyName: 'Other name', addressLine1: '1 Road', gstin: '36AABCU9603R1ZM' });
    expect(dup.status).toBe(409);
    const detail = await admin.get(`/customers/${ok.body.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.contacts).toHaveLength(1);
  });

  it('versions prices: a new version closes the previous one and history keeps both', async () => {
    const admin = await login('admin@test.local');
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const res = await send.post(admin, `/products/${m.oil.id}/prices`, { listPrice: '1100', unitPrice: '990', discountPercent: '0', effectiveFrom: tomorrow, note: 'Revision' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const history = await admin.get(`/products/${m.oil.id}/price-history`);
    expect(history.status).toBe(200);
    const versions = await prisma.productPrice.findMany({ where: { productId: m.oil.id }, orderBy: { version: 'asc' } });
    expect(versions.map((v) => v.version)).toEqual([1, 2]);
    expect(versions[0].effectiveTo).not.toBeNull();
    // Today's quotations still use version 1.
    const user = await login('user@test.local');
    const preview = await send.post(user, '/quotations/preview', quotationBody(m));
    expect(preview.body.calculation.lines[0].unitPrice).toBe('900.00');
  });

  it('rejects products without the mandatory fields', async () => {
    const admin = await login('admin@test.local');
    const res = await send.post(admin, '/products', { productCode: 'X1', name: 'X', description: '', packageSize: '0', uom: 'GAL', moq: '1' });
    expect(res.status).toBe(400);
  });

  it('does not let a quotation user manage masters', async () => {
    const user = await login('user@test.local');
    expect((await send.post(user, '/customers', { companyName: 'Acme', addressLine1: '12 Main Road' })).status).toBe(403);
    expect((await send.post(user, '/products', { productCode: 'X1', name: 'Xx', description: 'Xx', packageSize: '1', uom: 'KG', moq: '1' })).status).toBe(403);
    expect((await user.get('/customers')).status).toBe(200);
  });
});

describe('templates', () => {
  it('publishes a new version without changing the one frozen on issued quotations', async () => {
    const user = await login('user@test.local');
    const draft = await send.post(user, '/quotations', quotationBody(m));
    const issued = await send.post(user, `/quotations/${draft.body.id}/issue`);
    const frozenVersion = issued.body.templateVersionId;

    const admin = await login('admin@test.local');
    const created = await send.post(admin, `/templates/${m.template.id}/versions`);
    expect(created.status, JSON.stringify(created.body)).toBeLessThan(300);
    const published = await send.post(admin, `/templates/${m.template.id}/versions/${created.body.id}/publish`);
    expect(published.status, JSON.stringify(published.body)).toBe(200);
    const old = await prisma.templateVersion.findUniqueOrThrow({ where: { id: frozenVersion } });
    expect(old.status).toBe('RETIRED');
    expect((await user.get(`/quotations/${draft.body.id}`)).body.templateVersionId).toBe(frozenVersion);
    await expect(prisma.templateVersion.update({ where: { id: frozenVersion }, data: { layoutHtml: 'x' } })).rejects.toThrow();
  });

  it('marks the provisional layout on previews', async () => {
    const user = await login('user@test.local');
    const res = await send.post(user, '/quotations/preview', { ...quotationBody(m), includeDocument: true });
    expect(res.status).toBe(200);
    expect(res.body.templateApproved).toBe(false);
    expect(res.body.html).toMatch(/PROVISIONAL/);
    expect(res.body.html).toMatch(/DRAFT/);
  });
});

describe('dashboard, reports and settings', () => {
  it('reports real data and exports the register', async () => {
    const user = await login('user@test.local');
    const draft = await send.post(user, '/quotations', quotationBody(m));
    await send.post(user, `/quotations/${draft.body.id}/issue`);
    const admin = await login('admin@test.local');
    const dash = await admin.get('/dashboard');
    expect(dash.status).toBe(200);
    const json = await admin.get('/reports/register');
    expect(json.status).toBe(200);
    const xlsx = await admin.get('/reports/register?format=xlsx').buffer(true);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toMatch(/spreadsheetml/);
    expect((await admin.get('/reports/customers')).status).toBe(200);
    // The product-wise report is off until the client confirms it.
    expect((await admin.get('/reports/products')).body).toEqual({ enabled: false, rows: [] });
    const search = await admin.get(`/search?q=${encodeURIComponent('Test Customer')}`);
    expect(search.status).toBe(200);
  });

  it('validates the numbering pattern and audits changes', async () => {
    const admin = await login('admin@test.local');
    const bad = await send.put(admin, '/settings/numbering', { pattern: '{ENG}', sequencePadding: 2, resetPolicy: 'DAILY', companyCode: 'NB', revisionMode: 'SUFFIX', revisionSuffix: '-R{REV}', confirmed: false });
    expect(bad.status).toBe(400);
    const ok = await send.put(admin, '/settings/numbering', { pattern: 'Q/{YYYY}/{SEQ}', sequencePadding: 4, resetPolicy: 'YEARLY', companyCode: 'NB', revisionMode: 'SUFFIX', revisionSuffix: '-R{REV}', confirmed: true });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'settings.updated' } })).toBe(1);
    const user = await login('user@test.local');
    const draft = await send.post(user, '/quotations', quotationBody(m));
    const issued = await send.post(user, `/quotations/${draft.body.id}/issue`);
    expect(issued.body.quotationNumber).toMatch(/^Q\/\d{4}\/0001$/);
  });
});
