import type { Logger } from 'pino';
import { createUser } from './bootstrap';
import { prisma, type Prisma } from './db';
import { DEFAULTS } from './settings';
import type { RenderData } from './templates/render';

function daysOffset(days: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Populates rich, realistic S R ENGINEERS sample data across Customers, Products, Prices,
 * Pricing Rules, Quotations (Issued, Draft, Superseded), Sequences, and Audit Logs so every
 * screen (Dashboard, Charts, Quotations, History, Masters, Reports, Audit) is immediately populated.
 *
 * Runs automatically on startup when no customers exist yet. Disable with ENABLE_SAMPLE_DATA=false.
 */
export async function ensureSampleData(logger: Logger): Promise<void> {
  if (process.env.ENABLE_SAMPLE_DATA === 'false') return;
  const existingCustomers = await prisma.customer.count();
  if (existingCustomers > 0) return;

  logger.info('Seeding S R ENGINEERS sample data across all modules…');

  // 1. Ensure Sample Admin & Sales Engineer accounts with engineer codes & phone numbers
  const admin = await createUser('admin@quotation.local', 'Ranjay Waghray', 'ADMIN', 'DevAdmin-2026q', false);
  await prisma.user.update({
    where: { id: admin.id },
    data: {
      name: 'Ranjay Waghray',
      engineerCode: 'RW',
      phone: '+91-9848071487',
      designation: 'Director — Sales',
    },
  });

  const sales = await createUser('sales.user@quotation.local', 'Suresh Kulkarni', 'QUOTATION_USER', 'DevSales-2026q', false);
  await prisma.user.update({
    where: { id: sales.id },
    data: {
      engineerCode: 'SK',
      phone: '+91-9848071520',
      designation: 'Sales Engineer',
    },
  });

  // 2. Ensure Settings (Company, Numbering, Reports enabled so Product Reports also show data)
  await prisma.setting.upsert({
    where: { key: 'company' },
    create: { key: 'company', value: DEFAULTS.company as object },
    update: { value: DEFAULTS.company as object },
  });
  await prisma.setting.upsert({
    where: { key: 'numbering' },
    create: { key: 'numbering', value: DEFAULTS.numbering as object },
    update: { value: DEFAULTS.numbering as object },
  });
  await prisma.setting.upsert({
    where: { key: 'reports' },
    create: { key: 'reports', value: { productSummaryEnabled: true } },
    update: { value: { productSummaryEnabled: true } },
  });

  const castrolTpl = await prisma.quotationTemplate.findUniqueOrThrow({
    where: { code: 'CASTROL' },
    include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
  });
  const tegutecTpl = await prisma.quotationTemplate.findUniqueOrThrow({
    where: { code: 'TEGUTEC' },
    include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
  });

  // 3. Customers & Contacts
  const customerSpecs = [
    {
      customerCode: 'CUS00001',
      companyName: 'Polymer Industries',
      addressLine1: 'Plot 14, Industrial Estate, Cherlapally',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500051',
      gstin: '36AABCP4821K1Z5',
      phone: '+91-40-27261144',
      email: 'purchase@polymerindustries.in',
      defaultPaymentTerms: '100% against Proforma Invoice',
      defaultDeliveryTerms: 'Ex-stock',
      contacts: [
        { name: 'Mr. Krishna Reddy', designation: 'Purchase Manager', phone: '+91-9848112233', email: 'krishna.reddy@polymerindustries.in', isPrimary: true },
        { name: 'Mr. Srinivas Rao', designation: 'Plant Maintenance', phone: '+91-9848112244', email: 'maint@polymerindustries.in', isPrimary: false },
      ],
    },
    {
      customerCode: 'CUS00002',
      companyName: 'Deccan Precision Engineering Pvt Ltd',
      addressLine1: 'Phase III, Balanagar Industrial Area',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500037',
      gstin: '36AAACD9012M1Z2',
      phone: '+91-40-23774510',
      email: 'procurement@deccanprecision.co.in',
      defaultPaymentTerms: '30 days credit from invoice date',
      defaultDeliveryTerms: 'Within 3 working days',
      contacts: [
        { name: 'Mr. Ramesh Naidu', designation: 'Plant Head', phone: '+91-9849022331', email: 'ramesh@deccanprecision.co.in', isPrimary: true },
      ],
    },
    {
      customerCode: 'CUS00003',
      companyName: 'Sri Venkateswara Auto Components',
      addressLine1: 'IDA Pashamylaram, Patancheru',
      city: 'Sangareddy',
      state: 'Telangana',
      pincode: '502307',
      gstin: '36AABCS7741L1Z9',
      phone: '+91-8455-224190',
      email: 'stores@svautocomponents.in',
      defaultPaymentTerms: '100% against Proforma Invoice',
      defaultDeliveryTerms: 'Ex-stock',
      contacts: [
        { name: 'Ms. Lakshmi Prasad', designation: 'Procurement Lead', phone: '+91-9701554422', email: 'lakshmi@svautocomponents.in', isPrimary: true },
      ],
    },
    {
      customerCode: 'CUS00004',
      companyName: 'Bharat Heavy Fabrication Works',
      addressLine1: 'Road No. 9, IDA Jeedimetla',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500055',
      gstin: '36AAAFB6123R1Z1',
      phone: '+91-40-23098871',
      email: 'materials@bhfw.in',
      defaultPaymentTerms: '50% advance, 50% against delivery',
      defaultDeliveryTerms: 'Ex-works Secunderabad',
      contacts: [
        { name: 'Mr. Anil Sharma', designation: 'Maintenance Manager', phone: '+91-9989112200', email: 'anil.sharma@bhfw.in', isPrimary: true },
      ],
    },
    {
      customerCode: 'CUS00005',
      companyName: 'Apex Hydraulic & CNC Systems',
      addressLine1: 'Sector 7, MIDC Bhosari',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411026',
      gstin: '27AADCA8834N1Z8',
      phone: '+91-20-27124455',
      email: 'buying@apexhydraulics.in',
      defaultPaymentTerms: '30 days NEFT',
      defaultDeliveryTerms: 'Ex-stock, dispatch via transport',
      contacts: [
        { name: 'Mr. Vikram Deshmukh', designation: 'General Manager', phone: '+91-9822334455', email: 'vikram@apexhydraulics.in', isPrimary: true },
      ],
    },
  ];

  const customers: Prisma.CustomerGetPayload<{ include: { contacts: true } }>[] = [];
  for (const c of customerSpecs) {
    const created = await prisma.customer.create({
      data: {
        customerCode: c.customerCode,
        companyName: c.companyName,
        addressLine1: c.addressLine1,
        city: c.city,
        state: c.state,
        pincode: c.pincode,
        gstin: c.gstin,
        phone: c.phone,
        email: c.email,
        defaultPaymentTerms: c.defaultPaymentTerms,
        defaultDeliveryTerms: c.defaultDeliveryTerms,
        createdById: admin.id,
        updatedById: admin.id,
        contacts: { create: c.contacts.map((ct) => ({ ...ct, createdById: admin.id, updatedById: admin.id })) },
      },
      include: { contacts: true },
    });
    customers.push(created);
  }
  await prisma.codeCounter.upsert({ where: { name: 'customer' }, create: { name: 'customer', lastNumber: 5 }, update: { lastNumber: 5 } });

  // 4. Products & Approved Price Versions
  const effectiveDate = daysOffset(-90);
  const productSpecs = [
    {
      productCode: '2710',
      name: 'Castrol CRB Turbo Max 15W40 CI4+',
      description: 'Castrol CRB Plus 20W-40 / Oil for forklift — heavy-duty diesel engine lubricant',
      packageSize: 210,
      uom: 'LITRE' as const,
      moq: 210,
      listPrice: 218.0,
      unitPrice: 205.0,
      discountPercent: 0,
    },
    {
      productCode: '2710-CRB',
      name: 'Castrol CRB Plus 20W-40',
      description: 'Castrol CRB Plus 20W-40 / Oil for forklift — multigrade engine oil',
      packageSize: 210,
      uom: 'LITRE' as const,
      moq: 210,
      listPrice: 228.0,
      unitPrice: 216.58,
      discountPercent: 0,
    },
    {
      productCode: '2710-HYD',
      name: 'Castrol Hyspin AWS 68',
      description: 'Anti-wear hydraulic oil ISO VG 68 for industrial hydraulic presses and CNC machines',
      packageSize: 210,
      uom: 'LITRE' as const,
      moq: 210,
      listPrice: 204.0,
      unitPrice: 192.0,
      discountPercent: 2,
    },
    {
      productCode: '2710-CUT',
      name: 'Castrol Cooledge BI',
      description: 'Biostable milky soluble metalworking cutting oil for general machining',
      packageSize: 20,
      uom: 'LITRE' as const,
      moq: 20,
      listPrice: 265.0,
      unitPrice: 248.0,
      discountPercent: 0,
    },
    {
      productCode: '2710-GRS',
      name: 'Castrol Spheerol AP3',
      description: 'Multi-purpose lithium base bearing grease NLGI 3 for industrial motors',
      packageSize: 18,
      uom: 'KG' as const,
      moq: 18,
      listPrice: 335.0,
      unitPrice: 315.0,
      discountPercent: 0,
    },
    {
      productCode: '8209-TT',
      name: 'TaeguTec CNMG 120408-MT TT8125',
      description: 'CVD coated carbide turning inserts for steel medium machining (pack of 10)',
      packageSize: 1,
      uom: 'KG' as const,
      moq: 1,
      listPrice: 5200.0,
      unitPrice: 4850.0,
      discountPercent: 5,
    },
  ];

  const products: Prisma.ProductGetPayload<{ include: { prices: true } }>[] = [];
  for (const p of productSpecs) {
    const created = await prisma.product.create({
      data: {
        productCode: p.productCode,
        name: p.name,
        description: p.description,
        packageSize: p.packageSize,
        uom: p.uom,
        moq: p.moq,
        createdById: admin.id,
        updatedById: admin.id,
        prices: {
          create: {
            version: 1,
            listPrice: p.listPrice,
            unitPrice: p.unitPrice,
            discountPercent: p.discountPercent,
            effectiveFrom: effectiveDate,
            note: 'Approved S R ENGINEERS price list',
            createdById: admin.id,
          },
        },
      },
      include: { prices: true },
    });
    products.push(created);
  }

  // 5. Client-Approved Pricing Rules
  const globalRule = await prisma.pricingRule.create({
    data: {
      name: 'S R ENGINEERS Standard Lubricant Pricing (18% GST)',
      scope: 'GLOBAL',
      basePrice: 'UNIT_PRICE',
      priceBasis: 'PER_PACK',
      discountMode: 'PERCENT',
      maxDiscountPercent: 10,
      gstMode: 'EXCLUSIVE',
      gstRate: 18,
      freightMode: 'NOT_APPLICABLE',
      effectiveFrom: effectiveDate,
      active: true,
      clientApproved: true,
      notes: 'Standard 18% GST exclusive pricing for Castrol & industrial supplies.',
      createdById: admin.id,
      updatedById: admin.id,
    },
  });

  const tegutecRule = await prisma.pricingRule.create({
    data: {
      name: 'TaeguTec Tooling Pricing (18% GST)',
      scope: 'TEMPLATE',
      templateId: tegutecTpl.id,
      basePrice: 'UNIT_PRICE',
      priceBasis: 'PER_PACK',
      discountMode: 'PERCENT',
      maxDiscountPercent: 12,
      gstMode: 'EXCLUSIVE',
      gstRate: 18,
      freightMode: 'NOT_APPLICABLE',
      effectiveFrom: effectiveDate,
      active: true,
      clientApproved: true,
      notes: 'Approved pricing rule for TaeguTec carbide inserts and holders.',
      createdById: admin.id,
      updatedById: admin.id,
    },
  });

  // Helper to create a fully populated quotation with items & renderSnapshot
  async function seedQuotation(opts: {
    quotationNumber: string | null;
    status: 'DRAFT' | 'ISSUED' | 'SUPERSEDED' | 'CANCELLED';
    customerIdx: number;
    template: typeof castrolTpl;
    rule: typeof globalRule;
    subject: string;
    reference: string | null;
    customerInquiry: string | null;
    daysAgo: number;
    validityDays: number;
    sender: typeof admin;
    lines: { prodIdx: number; qty: number }[];
    revisionOfId?: string;
    revisionNo?: number;
  }) {
    const cust = customers[opts.customerIdx];
    const contact = cust.contacts[0] ?? null;
    const qDate = daysOffset(-opts.daysAgo);
    const validUntil = daysOffset(-opts.daysAgo + opts.validityDays);
    const createdAt = new Date(qDate.getTime() + 9 * 3600_000);

    let subtotal = 0;
    let discountTotal = 0;
    let taxableTotal = 0;
    let gstTotal = 0;
    let grandTotal = 0;

    const itemPayloads = opts.lines.map((l, idx) => {
      const prod = products[l.prodIdx];
      const price = prod.prices[0];
      const gross = Number((price.unitPrice * l.qty).toFixed(2));
      const discAmt = Number(((gross * price.discountPercent) / 100).toFixed(2));
      const landing = Number((price.unitPrice * (1 - price.discountPercent / 100)).toFixed(2));
      const taxable = Number((gross - discAmt).toFixed(2));
      const gstAmt = Number(((taxable * opts.rule.gstRate) / 100).toFixed(2));
      const lineTotal = Number((taxable + gstAmt).toFixed(2));

      subtotal += gross;
      discountTotal += discAmt;
      taxableTotal += taxable;
      gstTotal += gstAmt;
      grandTotal += lineTotal;

      return {
        lineNo: idx + 1,
        productId: prod.id,
        productCode: prod.productCode,
        productName: prod.name,
        description: prod.description,
        packageSize: prod.packageSize,
        uom: prod.uom,
        moq: prod.moq,
        quantity: l.qty,
        listPrice: price.listPrice,
        unitPrice: price.unitPrice,
        discountPercent: price.discountPercent,
        discountAmount: discAmt,
        landingPrice: landing,
        taxableAmount: taxable,
        gstRate: opts.rule.gstRate,
        gstAmount: gstAmt,
        freightAmount: 0,
        lineTotal,
        priceVersionId: price.id,
        pricingRuleId: opts.rule.id,
        priceOverridden: false,
        ruleSnapshot: { id: opts.rule.id, name: opts.rule.name, gstRate: opts.rule.gstRate, approved: true },
      };
    });

    const addressLines = [cust.addressLine1, [cust.city, cust.state].filter(Boolean).join(', ')].filter(Boolean);
    const renderSnapshot: RenderData = {
      quotation: {
        number: opts.quotationNumber ?? 'DRAFT',
        date: iso(qDate),
        subject: opts.subject,
        reference: opts.reference,
        customerInquiry: opts.customerInquiry,
        deliveryTerms: cust.defaultDeliveryTerms ?? 'Ex-stock',
        paymentTerms: cust.defaultPaymentTerms ?? '100% against Proforma Invoice',
        priceValidityDays: opts.validityDays,
        validUntil: iso(validUntil),
        additionalNotes: null,
        revisionNo: opts.revisionNo ?? 0,
      },
      company: DEFAULTS.company,
      customer: {
        customerCode: cust.customerCode,
        companyName: cust.companyName,
        addressLines,
        gstin: cust.gstin,
        phone: cust.phone,
        email: cust.email,
      },
      contact: contact ? { name: contact.name, designation: contact.designation, phone: contact.phone, email: contact.email } : null,
      sender: {
        name: opts.sender.name,
        designation: opts.sender.designation,
        phone: opts.sender.phone,
        email: opts.sender.email,
        engineerCode: opts.sender.engineerCode,
      },
      items: itemPayloads.map((it) => ({
        lineNo: it.lineNo,
        productCode: it.productCode,
        productName: it.productName,
        description: it.description,
        packageSize: String(it.packageSize),
        uom: it.uom,
        moq: String(it.moq),
        quantity: String(it.quantity),
        listPrice: it.listPrice.toFixed(2),
        unitPrice: it.unitPrice.toFixed(2),
        discountPercent: it.discountPercent.toFixed(2),
        landingPrice: it.landingPrice.toFixed(2),
        taxableAmount: it.taxableAmount.toFixed(2),
        gstRate: it.gstRate.toFixed(2),
        gstAmount: it.gstAmount.toFixed(2),
        freightAmount: it.freightAmount.toFixed(2),
        lineTotal: it.lineTotal.toFixed(2),
      })),
      totals: {
        subtotal: subtotal.toFixed(2),
        discountTotal: discountTotal.toFixed(2),
        taxableTotal: taxableTotal.toFixed(2),
        gstTotal: gstTotal.toFixed(2),
        freightTotal: '0.00',
        roundOff: '0.00',
        grandTotal: grandTotal.toFixed(2),
      },
      freightNotes: [],
    };

    const created = await prisma.quotation.create({
      data: {
        quotationNumber: opts.quotationNumber,
        status: opts.status,
        customerId: cust.id,
        contactId: contact?.id ?? null,
        templateId: opts.template.id,
        templateVersionId: opts.status === 'DRAFT' ? null : (opts.template.versions[0]?.id ?? null),
        subject: opts.subject,
        reference: opts.reference,
        customerInquiry: opts.customerInquiry,
        quotationDate: qDate,
        deliveryTerms: cust.defaultDeliveryTerms ?? 'Ex-stock',
        paymentTerms: cust.defaultPaymentTerms ?? '100% against Proforma Invoice',
        priceValidityDays: opts.validityDays,
        validUntil,
        senderUserId: opts.sender.id,
        customerSnapshot: opts.status === 'DRAFT' ? undefined : (renderSnapshot.customer as object),
        senderSnapshot: opts.status === 'DRAFT' ? undefined : (renderSnapshot.sender as object),
        renderSnapshot: opts.status === 'DRAFT' ? undefined : (renderSnapshot as unknown as object),
        subtotal: Number(subtotal.toFixed(2)),
        discountTotal: Number(discountTotal.toFixed(2)),
        taxableTotal: Number(taxableTotal.toFixed(2)),
        gstTotal: Number(gstTotal.toFixed(2)),
        freightTotal: 0,
        roundOff: 0,
        grandTotal: Number(grandTotal.toFixed(2)),
        freightNote: 'FOC for 5 Barrels or more',
        revisionOfId: opts.revisionOfId ?? null,
        revisionNo: opts.revisionNo ?? 0,
        issuedAt: opts.status === 'DRAFT' ? null : createdAt,
        issuedById: opts.status === 'DRAFT' ? null : opts.sender.id,
        createdAt,
        createdById: opts.sender.id,
        updatedById: opts.sender.id,
        items: { create: itemPayloads },
      },
    });
    await prisma.quotation.update({ where: { id: created.id }, data: { rootId: opts.revisionOfId ?? created.id } });
    return created;
  }

  // 6. Quotations across months & statuses
  const q0 = await seedQuotation({
    quotationNumber: 'SRE/CIL/100700',
    status: 'SUPERSEDED',
    customerIdx: 0,
    template: castrolTpl,
    rule: globalRule,
    subject: 'Quotation for Castrol Lubricants (Initial)',
    reference: 'Initial enquiry email',
    customerInquiry: 'Castrol CRB Plus 20W-40 / Oil for forklift',
    daysAgo: 62,
    validityDays: 30,
    sender: admin,
    lines: [{ prodIdx: 1, qty: 210 }],
  });

  // Exact match to the client's S R ENGINEERS sample PDF!
  await seedQuotation({
    quotationNumber: 'SRE/CIL/100701',
    status: 'ISSUED',
    customerIdx: 0,
    template: castrolTpl,
    rule: globalRule,
    subject: 'Quotation for Castrol Lubricants',
    reference: 'Your telephonic conversation with Mr. Ranjay at noon today.',
    customerInquiry: 'Castrol CRB Plus 20W-40 / Oil for forklift',
    daysAgo: 5,
    validityDays: 60,
    sender: admin,
    lines: [
      { prodIdx: 0, qty: 210 },
      { prodIdx: 1, qty: 210 },
    ],
    revisionOfId: q0.id,
    revisionNo: 1,
  });

  await seedQuotation({
    quotationNumber: 'SRE/CIL/100702',
    status: 'ISSUED',
    customerIdx: 1,
    template: castrolTpl,
    rule: globalRule,
    subject: 'Quotation for Hydraulic Oil & Industrial Grease',
    reference: 'Plant maintenance requirement Q4',
    customerInquiry: 'ISO VG 68 Hydraulic Oil and Lithium AP3 Grease',
    daysAgo: 42,
    validityDays: 90,
    sender: admin,
    lines: [
      { prodIdx: 2, qty: 420 },
      { prodIdx: 4, qty: 36 },
    ],
  });

  // Expiring within 4 days so the Expiring Soon card highlights!
  await seedQuotation({
    quotationNumber: 'SRE/CIL/100703',
    status: 'ISSUED',
    customerIdx: 2,
    template: castrolTpl,
    rule: globalRule,
    subject: 'Quotation for Castrol Metalworking & Engine Oils',
    reference: 'Enquiry Ref: SVAC/PUR/2026/088',
    customerInquiry: 'Soluble cutting oil and diesel engine oil',
    daysAgo: 26,
    validityDays: 30,
    sender: sales,
    lines: [
      { prodIdx: 3, qty: 100 },
      { prodIdx: 0, qty: 210 },
    ],
  });

  await seedQuotation({
    quotationNumber: 'SRE/CIL/100704',
    status: 'ISSUED',
    customerIdx: 4,
    template: tegutecTpl,
    rule: tegutecRule,
    subject: 'Quotation for TaeguTec CNC Turning Inserts',
    reference: 'CNC Shopfloor Tooling RFQ',
    customerInquiry: 'CNMG 120408 Carbide Inserts for alloy steel',
    daysAgo: 18,
    validityDays: 45,
    sender: admin,
    lines: [{ prodIdx: 5, qty: 15 }],
  });

  await seedQuotation({
    quotationNumber: null,
    status: 'DRAFT',
    customerIdx: 3,
    template: castrolTpl,
    rule: globalRule,
    subject: 'Quotation for Bulk Forklift & Hydraulic Lubricants',
    reference: 'Site visit with Mr. Anil Sharma',
    customerInquiry: 'Bulk barrel supply for Jeedimetla fabrication unit',
    daysAgo: 1,
    validityDays: 30,
    sender: admin,
    lines: [
      { prodIdx: 1, qty: 210 },
      { prodIdx: 2, qty: 210 },
    ],
  });

  // Set quotation sequence counter so next issued quotation continues cleanly from 100705
  await prisma.quotationSequence.upsert({
    where: { seqKey: 'ALL|SRE/CIL/{SEQ}' },
    create: { seqKey: 'ALL|SRE/CIL/{SEQ}', lastNumber: 100704 },
    update: { lastNumber: 100704 },
  });

  // 7. Sample Audit Log entries for Dashboard & Audit Logs page
  const auditEntries = [
    { actorId: admin.id, actorEmail: admin.email, action: 'settings.updated', entity: 'setting', entityId: 'company', metadata: { company: 'S R ENGINEERS' }, occurredAt: daysOffset(-65) },
    { actorId: admin.id, actorEmail: admin.email, action: 'customer.created', entity: 'customer', entityId: customers[0].id, metadata: { companyName: 'Polymer Industries' }, occurredAt: daysOffset(-63) },
    { actorId: admin.id, actorEmail: admin.email, action: 'pricing.rule_created', entity: 'pricing_rule', entityId: globalRule.id, metadata: { name: globalRule.name }, occurredAt: daysOffset(-62) },
    { actorId: admin.id, actorEmail: admin.email, action: 'quotation.issued', entity: 'quotation', entityId: q0.id, metadata: { quotationNumber: 'SRE/CIL/100700' }, occurredAt: daysOffset(-62) },
    { actorId: sales.id, actorEmail: sales.email, action: 'quotation.issued', entity: 'quotation', entityId: null, metadata: { quotationNumber: 'SRE/CIL/100703' }, occurredAt: daysOffset(-26) },
    { actorId: admin.id, actorEmail: admin.email, action: 'quotation.revision_issued', entity: 'quotation', entityId: null, metadata: { quotationNumber: 'SRE/CIL/100701' }, occurredAt: daysOffset(-5) },
  ];
  await prisma.auditLog.createMany({ data: auditEntries });

  logger.info('S R ENGINEERS sample data seeded (5 customers, 6 products, 2 rules, 6 quotations, 6 audit entries).');
}
