import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/db';
import { createUser, ensureRoles } from '../src/bootstrap';
import { ensureTemplates } from '../src/database-bootstrap';

export const ORIGIN = 'http://localhost:3101';
export const PASSWORD = 'TestPassw0rd-Strong';

export async function resetDb() {
  await prisma.quotationItem.deleteMany({});
  await prisma.quotation.deleteMany({});
  await prisma.pricingRule.deleteMany({});
  await prisma.productPrice.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.customerContact.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.templateVersion.deleteMany({});
  await prisma.quotationTemplate.deleteMany({});
  await prisma.session.deleteMany({});
  await prisma.auditLog.deleteMany({});
  await prisma.setting.deleteMany({});
  await prisma.quotationSequence.deleteMany({});
  await prisma.codeCounter.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.rolePermission.deleteMany({});
  await prisma.role.deleteMany({});
  await ensureRoles();
  await ensureTemplates();
  const admin = await createUser('admin@test.local', 'Test Admin', 'ADMIN', PASSWORD, false);
  const user = await createUser('user@test.local', 'Test Sales User', 'QUOTATION_USER', PASSWORD, false);
  const other = await createUser('other@test.local', 'Other Sales User', 'QUOTATION_USER', PASSWORD, false);
  await prisma.user.update({ where: { id: admin.id }, data: { engineerCode: 'AD' } });
  await prisma.user.update({ where: { id: user.id }, data: { engineerCode: 'SU' } });
  await prisma.user.update({ where: { id: other.id }, data: { engineerCode: 'OT' } });
  await prisma.setting.create({
    data: { key: 'numbering', value: { pattern: '{ENG}{CMP}{YY}{MM}{DD}{SEQ}', sequencePadding: 2, resetPolicy: 'DAILY', companyCode: 'TC', revisionMode: 'SUFFIX', revisionSuffix: '-R{REV}', confirmed: false } },
  });
  return { admin, user, other };
}

export const app = createApp();

export async function login(email: string, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/auth/login').set('Origin', ORIGIN).send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

type Agent = Awaited<ReturnType<typeof login>>;
/** Requests with the Origin header the CSRF check expects. */
export const send = {
  post: (a: Agent, url: string, body?: object) => a.post(url).set('Origin', ORIGIN).send(body ?? {}),
  put: (a: Agent, url: string, body?: object) => a.put(url).set('Origin', ORIGIN).send(body ?? {}),
  del: (a: Agent, url: string) => a.delete(url).set('Origin', ORIGIN),
};

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

/** Two products with approved prices, one GLOBAL rule (18% GST exclusive, max 10% discount) and a customer. */
export async function seedMasters(adminId: string) {
  const oil = await prisma.product.create({
    data: {
      productCode: 'T-OIL-20', name: 'Test Oil 20 L', description: 'Test oil description', packageSize: 20, uom: 'LITRE', moq: 2, createdById: adminId, updatedById: adminId,
      prices: { create: { version: 1, listPrice: 1000, unitPrice: 900, discountPercent: 0, effectiveFrom: daysAgo(10), createdById: adminId } },
    },
  });
  const grease = await prisma.product.create({
    data: {
      productCode: 'T-GRS-18', name: 'Test Grease 18 kg', description: 'Test grease description', packageSize: 18, uom: 'KG', moq: 1, createdById: adminId, updatedById: adminId,
      prices: { create: { version: 1, listPrice: 500, unitPrice: 450.5, discountPercent: 5, effectiveFrom: daysAgo(10), createdById: adminId } },
    },
  });
  const rule = await prisma.pricingRule.create({
    data: { name: 'Test rule', scope: 'GLOBAL', basePrice: 'UNIT_PRICE', priceBasis: 'PER_PACK', discountMode: 'PERCENT', maxDiscountPercent: 10, gstMode: 'EXCLUSIVE', gstRate: 18, freightMode: 'NOT_APPLICABLE', effectiveFrom: daysAgo(10), createdById: adminId },
  });
  const customer = await prisma.customer.create({
    data: {
      customerCode: 'CUS00001', companyName: 'Test Customer Pvt Ltd', addressLine1: '1 Test Road', city: 'Hyderabad', state: 'Telangana', pincode: '500001',
      defaultPaymentTerms: '30 days', defaultDeliveryTerms: 'Ex-works', createdById: adminId, updatedById: adminId,
      contacts: { create: { name: 'Test Contact', isPrimary: true, createdById: adminId, updatedById: adminId } },
    },
    include: { contacts: true },
  });
  const template = await prisma.quotationTemplate.findUniqueOrThrow({ where: { code: 'CASTROL' } });
  return { oil, grease, rule, customer, contact: customer.contacts[0], template };
}

export type Masters = Awaited<ReturnType<typeof seedMasters>>;

export function quotationBody(m: Masters, items: object[] = [{ productId: m.oil.id, quantity: '4' }], extra: object = {}) {
  return {
    customerId: m.customer.id,
    contactId: m.contact.id,
    templateId: m.template.id,
    subject: 'Supply of lubricants',
    reference: 'Your enquiry',
    quotationDate: new Date().toISOString().slice(0, 10),
    items,
    ...extra,
  };
}
