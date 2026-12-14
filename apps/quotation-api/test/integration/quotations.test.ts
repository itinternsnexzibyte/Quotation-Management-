import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/db';
import { app, login, quotationBody, resetDb, seedMasters, send, type Masters } from '../helpers';
import request from 'supertest';

let m: Masters;
let ids: Awaited<ReturnType<typeof resetDb>>;

beforeEach(async () => {
  ids = await resetDb();
  m = await seedMasters(ids.admin.id);
});

async function createDraft(agent: Awaited<ReturnType<typeof login>>, body: object = quotationBody(m)) {
  const res = await send.post(agent, '/quotations', body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { id: string; status: string; grandTotal: string };
}

describe('server-side pricing', () => {
  it('calculates totals on the server and ignores client totals', async () => {
    const user = await login('user@test.local');
    const res = await send.post(user, '/quotations/preview', { ...quotationBody(m, [{ productId: m.oil.id, quantity: '4' }, { productId: m.grease.id, quantity: '1' }]), grandTotal: '1.00' });
    expect(res.status).toBe(200);
    expect(res.body.calculation.totals).toMatchObject({ taxableTotal: '4027.97', gstTotal: '725.03', grandTotal: '4753.00' });
    expect(res.body.calculation.rulesApproved).toBe(false);
  });

  it('rejects a tampered price from a user without override permission and audits it', async () => {
    const user = await login('user@test.local');
    const res = await send.post(user, '/quotations', quotationBody(m, [{ productId: m.oil.id, quantity: '4', unitPrice: '1.00' }]));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PRICE_OVERRIDE_FORBIDDEN');
    expect(await prisma.quotation.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'quotation.price_override_rejected' } })).toBe(1);
  });

  it('accepts the approved values echoed back unchanged', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user, quotationBody(m, [{ productId: m.oil.id, quantity: '4', unitPrice: '900', listPrice: '1000.00', discountPercent: '0' }]));
    expect(q.grandTotal).toBe('4248.00');
  });

  it('lets an administrator override within the rule limit, and not beyond', async () => {
    const admin = await login('admin@test.local');
    const ok = await send.post(admin, '/quotations', quotationBody(m, [{ productId: m.oil.id, quantity: '4', discountPercent: '10' }]));
    expect(ok.status).toBe(201);
    expect(ok.body.items[0].priceOverridden).toBe(true);
    const tooMuch = await send.post(admin, '/quotations', quotationBody(m, [{ productId: m.oil.id, quantity: '4', discountPercent: '15' }]));
    expect(tooMuch.status).toBe(400);
    const invalid = await send.post(admin, '/quotations', quotationBody(m, [{ productId: m.oil.id, quantity: '4', discountPercent: '150' }]));
    expect(invalid.status).toBe(400);
  });

  it('rejects quantities below the minimum order quantity', async () => {
    const user = await login('user@test.local');
    const res = await send.post(user, '/quotations', quotationBody(m, [{ productId: m.oil.id, quantity: '1' }]));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/minimum order quantity of 2/);
  });

  it('refuses to issue a draft without lines', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user, quotationBody(m, []));
    const res = await send.post(user, `/quotations/${q.id}/issue`);
    expect(res.status).toBe(400);
  });

  it('blocks quotation creation from a phone', async () => {
    const user = await login('user@test.local');
    const res = await user.post('/quotations/preview').set('Origin', 'http://localhost:3101').set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)').send(quotationBody(m));
    expect(res.status).toBe(403);
  });

  it('does not let a user without the terms permission change terms', async () => {
    await prisma.rolePermission.deleteMany({ where: { permissionCode: 'quotations.edit_terms', role: { code: 'QUOTATION_USER' } } });
    const user = await login('user@test.local');
    const res = await send.post(user, '/quotations', quotationBody(m, undefined, { paymentTerms: '90 days' }));
    expect(res.status).toBe(403);
  });
});

describe('issuing', () => {
  it('assigns a configured number, freezes the snapshot and stores a PDF', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    const res = await send.post(user, `/quotations/${q.id}/issue`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe('ISSUED');
    expect(res.body.quotationNumber).toMatch(/^SUTC\d{6}01$/);
    expect(res.body.pdfError).toBeNull();
    expect(res.body.hasPdf).toBe(true);
    const pdf = await user.get(`/quotations/${q.id}/pdf`).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });

  it('gives concurrent issues of different drafts unique sequential numbers', async () => {
    const user = await login('user@test.local');
    const drafts = [];
    for (let i = 0; i < 6; i++) drafts.push(await createDraft(user));
    const results = await Promise.all(drafts.map((d) => send.post(user, `/quotations/${d.id}/issue`)));
    results.forEach((r) => expect(r.status, JSON.stringify(r.body)).toBe(200));
    const numbers = results.map((r) => r.body.quotationNumber as string);
    expect(new Set(numbers).size).toBe(6);
    expect(numbers.map((n) => n.slice(-2)).sort()).toEqual(['01', '02', '03', '04', '05', '06']);
  });

  it('issues a draft only once when Issue is pressed twice at the same time', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    const [a, b] = await Promise.all([send.post(user, `/quotations/${q.id}/issue`), send.post(user, `/quotations/${q.id}/issue`)]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    expect(await prisma.quotationSequence.findFirst().then((s) => s?.lastNumber)).toBe(1);
  });

  it('keeps the issued snapshot when the master price changes later', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    const issued = await send.post(user, `/quotations/${q.id}/issue`);
    const before = await user.get(`/quotations/${q.id}/preview`);
    const admin = await login('admin@test.local');
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const priced = await send.post(admin, `/products/${m.oil.id}/prices`, { listPrice: '2000', unitPrice: '1900', discountPercent: '0', effectiveFrom: tomorrow });
    expect(priced.status, JSON.stringify(priced.body)).toBe(201);
    const after = await user.get(`/quotations/${q.id}`);
    expect(after.body.grandTotal).toBe(issued.body.grandTotal);
    expect(after.body.items[0].unitPrice).toBe('900.00');
    expect((await user.get(`/quotations/${q.id}/preview`)).text).toBe(before.text);
  });

  it('serves the identical stored PDF on every re-download', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    await send.post(user, `/quotations/${q.id}/issue`);
    const a = await user.get(`/quotations/${q.id}/pdf`).buffer(true);
    const b = await user.get(`/quotations/${q.id}/pdf`).buffer(true);
    expect(Buffer.compare(a.body, b.body)).toBe(0);
  });

  it('refuses to issue without an engineer code', async () => {
    await prisma.user.update({ where: { id: ids.user.id }, data: { engineerCode: null } });
    const user = await login('user@test.local');
    const q = await createDraft(user);
    const res = await send.post(user, `/quotations/${q.id}/issue`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CONFIGURATION_MISSING');
    expect(await prisma.quotation.count({ where: { status: 'ISSUED' } })).toBe(0);
  });
});

describe('idempotency and immutability', () => {
  it('creates one draft for a repeated submit with the same request id', async () => {
    const user = await login('user@test.local');
    const body = quotationBody(m, undefined, { clientRequestId: randomUUID() });
    const [a, b] = await Promise.all([send.post(user, '/quotations', body), send.post(user, '/quotations', body)]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect(await prisma.quotation.count()).toBe(1);
  });

  it('never edits or deletes an issued quotation', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    await send.post(user, `/quotations/${q.id}/issue`);
    expect((await send.put(user, `/quotations/${q.id}`, quotationBody(m))).status).toBe(409);
    expect((await send.del(user, `/quotations/${q.id}`)).status).toBe(409);
    // The database itself refuses, even outside the application.
    await expect(prisma.quotation.update({ where: { id: q.id }, data: { subject: 'changed' } })).rejects.toThrow();
    await expect(prisma.quotationItem.updateMany({ where: { quotationId: q.id }, data: { unitPrice: '1' } })).rejects.toThrow();
    await expect(prisma.auditLog.deleteMany({})).rejects.toThrow();
  });

  it('keeps approved price versions immutable in the database', async () => {
    await expect(prisma.productPrice.updateMany({ where: { productId: m.oil.id }, data: { unitPrice: '1' } })).rejects.toThrow();
  });
});

describe('revisions and cancellation', () => {
  it('revises with a suffix and supersedes the original only when the revision is issued', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    const issued = await send.post(user, `/quotations/${q.id}/issue`);
    const rev = await send.post(user, `/quotations/${q.id}/revise`);
    expect(rev.status).toBe(200);
    expect(rev.body.status).toBe('DRAFT');
    expect((await user.get(`/quotations/${q.id}`)).body.status).toBe('ISSUED');
    const revIssued = await send.post(user, `/quotations/${rev.body.id}/issue`);
    expect(revIssued.status, JSON.stringify(revIssued.body)).toBe(200);
    expect(revIssued.body.quotationNumber).toBe(`${issued.body.quotationNumber}-R1`);
    expect((await user.get(`/quotations/${q.id}`)).body.status).toBe('SUPERSEDED');
    const history = await user.get(`/quotations/${q.id}/history`);
    expect(history.body.map((h: { revisionNo: number }) => h.revisionNo)).toEqual([0, 1]);
    // A superseded quotation cannot be revised again.
    expect((await send.post(user, `/quotations/${q.id}/revise`)).status).toBe(409);
  });

  it('lets only an administrator cancel, with a reason', async () => {
    const user = await login('user@test.local');
    const q = await createDraft(user);
    await send.post(user, `/quotations/${q.id}/issue`);
    expect((await send.put(user, `/quotations/${q.id}/status`, { status: 'CANCELLED', reason: 'Customer withdrew' })).status).toBe(403);
    const admin = await login('admin@test.local');
    expect((await send.put(admin, `/quotations/${q.id}/status`, { status: 'CANCELLED', reason: 'no' })).status).toBe(400);
    const ok = await send.put(admin, `/quotations/${q.id}/status`, { status: 'CANCELLED', reason: 'Customer withdrew' });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('CANCELLED');
  });
});

describe('access control', () => {
  it('hides other users\' quotations and admin modules from a sales user', async () => {
    const other = await login('other@test.local');
    const theirs = await createDraft(other);
    const user = await login('user@test.local');
    expect((await user.get(`/quotations/${theirs.id}`)).status).toBe(404);
    expect((await user.get('/quotations')).body.total).toBe(0);
    for (const url of ['/users', '/audit-logs', '/pricing-rules', `/products/${m.oil.id}/price-history`, '/reports/register', '/settings']) {
      expect((await user.get(url)).status, url).toBe(403);
    }
    expect((await send.post(user, `/products/${m.oil.id}/prices`, { listPrice: '1', unitPrice: '1', discountPercent: '0', effectiveFrom: '2030-01-01' })).status).toBe(403);
    const admin = await login('admin@test.local');
    expect((await admin.get('/quotations')).body.total).toBe(1);
  });

  it('does not expose price history to a sales user through the product API', async () => {
    const user = await login('user@test.local');
    const res = await user.get(`/products/${m.oil.id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/listPrice|unitPrice/);
  });

  it('rejects requests without a session or after it expires', async () => {
    expect((await request(app).get('/quotations')).status).toBe(401);
    const user = await login('user@test.local');
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await user.get('/quotations')).status).toBe(401);
  });

  it('rejects state-changing requests from a foreign origin', async () => {
    const user = await login('user@test.local');
    const res = await user.post('/quotations').set('Origin', 'https://evil.example').send(quotationBody(m));
    expect(res.status).toBe(403);
  });
});
