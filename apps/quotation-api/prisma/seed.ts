/**
 * Development seed. Refused in production.
 *
 * Creates roles, the provisional templates, two development sign-in accounts and — only when
 * SEED_DEMO_DATA=true — a small set of clearly-labelled DEMO masters so every screen can be
 * exercised. Demo customers, products, prices and the demo pricing rule are NOT client data:
 * names start with "DEMO", and the demo rule is not client-approved, so every quotation shows the
 * provisional marking. Delete or deactivate them before UAT.
 */
import { loadDotEnv } from '@nexzi/server-core';
loadDotEnv();
import { prisma } from '../src/db';
import { createUser, ensureRoles } from '../src/bootstrap';
import { ensureTemplates } from '../src/database-bootstrap';
import { allocateCustomerCode } from '../src/numbering';
import { todayIst } from '../src/pricing/resolve';

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('The development seed must not run in production.');
  await ensureRoles();
  await ensureTemplates();
  const admin = await createUser(process.env.SEED_ADMIN_EMAIL ?? 'admin@quotation.local', 'Development Admin', 'ADMIN', process.env.SEED_ADMIN_PASSWORD ?? 'DevAdmin-2026q', false, true);
  const sales = await createUser(process.env.SEED_QUOTATION_USER_EMAIL ?? 'sales.user@quotation.local', 'Development Sales User', 'QUOTATION_USER', process.env.SEED_QUOTATION_USER_PASSWORD ?? 'DevSales-2026q', false, true);
  // Placeholder engineer codes so numbering can be exercised; replace with the client's real codes.
  await prisma.user.update({ where: { id: admin.id }, data: { engineerCode: admin.engineerCode ?? 'DEV1', designation: admin.designation ?? 'Administrator' } });
  await prisma.user.update({ where: { id: sales.id }, data: { engineerCode: sales.engineerCode ?? 'DEV2', designation: sales.designation ?? 'Sales' } });
  console.log('Roles, provisional templates and development accounts are ready.');

  if (process.env.SEED_DEMO_DATA !== 'true') return;
  if (await prisma.product.count()) {
    console.log('Products already exist — demo data not added again.');
    return;
  }
  const today = todayIst();
  await prisma.setting.upsert({
    where: { key: 'company' },
    update: {},
    create: { key: 'company', value: { name: 'DEMO Trading Company (replace in Settings)', addressLines: ['DEMO address line'], gstin: '', phone: '', email: '', website: '' } },
  });
  await prisma.setting.upsert({
    where: { key: 'numbering' },
    update: {},
    create: { key: 'numbering', value: { pattern: '{ENG}{CMP}{YY}{MM}{DD}{SEQ}', sequencePadding: 2, resetPolicy: 'DAILY', companyCode: 'DM', revisionMode: 'SUFFIX', revisionSuffix: '-R{REV}', confirmed: false } },
  });
  const products = [
    { productCode: 'DEMO-OIL-20', name: 'DEMO Industrial Oil 20 L', description: 'DEMO description — replace with the approved product master text.', packageSize: '20', uom: 'LITRE' as const, moq: '1' },
    { productCode: 'DEMO-OIL-210', name: 'DEMO Industrial Oil 210 L', description: 'DEMO description — replace with the approved product master text.', packageSize: '210', uom: 'LITRE' as const, moq: '1' },
    { productCode: 'DEMO-GREASE-18', name: 'DEMO Grease 18 kg', description: 'DEMO description — replace with the approved product master text.', packageSize: '18', uom: 'KG' as const, moq: '2' },
    { productCode: 'DEMO-COOLANT-5', name: 'DEMO Coolant 5 L', description: 'DEMO description — replace with the approved product master text.', packageSize: '5', uom: 'LITRE' as const, moq: '4' },
  ];
  const demoPrices = [
    { listPrice: '9800.00', unitPrice: '9500.00', discountPercent: '0' },
    { listPrice: '96000.00', unitPrice: '93500.00', discountPercent: '2' },
    { listPrice: '6400.00', unitPrice: '6200.00', discountPercent: '0' },
    { listPrice: '1850.00', unitPrice: '1800.00', discountPercent: '0' },
  ];
  for (const [i, p] of products.entries()) {
    await prisma.product.create({
      data: { ...p, createdById: admin.id, updatedById: admin.id, prices: { create: { version: 1, ...demoPrices[i], effectiveFrom: new Date(today.getTime() - 30 * 86_400_000), note: 'DEMO price — not client data', createdById: admin.id } } },
    });
  }
  await prisma.pricingRule.create({
    data: {
      name: 'DEMO rule — not client-approved',
      scope: 'GLOBAL',
      basePrice: 'UNIT_PRICE',
      priceBasis: 'PER_PACK',
      discountMode: 'PERCENT',
      maxDiscountPercent: '10',
      gstMode: 'EXCLUSIVE',
      gstRate: '18',
      freightMode: 'NOT_APPLICABLE',
      effectiveFrom: new Date(today.getTime() - 30 * 86_400_000),
      notes: 'DEMO only. Configure the client-confirmed GST, discount, freight and rounding rules before UAT.',
      createdById: admin.id,
    },
  });
  for (const c of [
    { companyName: 'DEMO Engineering Works', city: 'Hyderabad', state: 'Telangana', contacts: [{ name: 'DEMO Contact A', designation: 'Purchase Manager', isPrimary: true }] },
    { companyName: 'DEMO Auto Components', city: 'Pune', state: 'Maharashtra', contacts: [{ name: 'DEMO Contact B', designation: 'Stores', isPrimary: true }, { name: 'DEMO Contact C', designation: 'Maintenance' }] },
    { companyName: 'DEMO Precision Tools', city: 'Chennai', state: 'Tamil Nadu', contacts: [{ name: 'DEMO Contact D', designation: 'Procurement', isPrimary: true }] },
  ]) {
    await prisma.$transaction(async (tx) => {
      const customerCode = await allocateCustomerCode(tx);
      await tx.customer.create({
        data: {
          customerCode,
          companyName: c.companyName,
          addressLine1: 'DEMO address line',
          city: c.city,
          state: c.state,
          defaultPaymentTerms: 'DEMO payment terms',
          defaultDeliveryTerms: 'DEMO delivery terms',
          notes: 'DEMO customer — not client data',
          createdById: admin.id,
          updatedById: admin.id,
          contacts: { create: c.contacts.map((x) => ({ ...x, createdById: admin.id, updatedById: admin.id })) },
        },
      });
    });
  }
  console.log('DEMO masters added (4 products with demo prices, 1 demo rule, 3 demo customers). These are not client data.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
