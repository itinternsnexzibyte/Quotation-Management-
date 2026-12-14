import { z } from 'zod';
import { AppError, diff, idParam, listQuery, notFound, skipTake, toPage, type ApiRegistry } from '@nexzi/server-core';
import { prisma, Prisma } from '../db';
import { audit } from '../audit';
import { allocateCustomerCode } from '../numbering';
import { ownershipFilter } from '../quotations/service';
import { quotationWhere, toListItem } from '../quotations/routes';

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null));

// Indian GSTIN: 2-digit state code, 10-character PAN, entity digit, Z, checksum character.
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const customerBody = z.object({
  companyName: z.string().trim().min(2, 'Enter the company name.').max(200),
  addressLine1: z.string().trim().min(3, 'Enter the address.').max(200),
  addressLine2: opt(200),
  city: opt(80),
  state: opt(80),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'PIN code must be 6 digits.')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v || null)),
  country: z.string().trim().min(2).max(60),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(GSTIN_RE, 'Enter a valid 15-character GSTIN.')
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v || null)),
  phone: opt(40),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address.')
    .max(200)
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v || null)),
  defaultPaymentTerms: opt(1000),
  defaultDeliveryTerms: opt(1000),
  notes: opt(2000),
  status: z.enum(['ACTIVE', 'INACTIVE']),
});
// Defaults apply only on creation; an update changes exactly the fields it sends.
const customerCreate = customerBody.extend({ country: z.string().trim().min(2).max(60).default('India'), status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE') });

const contactBody = z.object({
  name: z.string().trim().min(2, 'Enter the contact name.').max(120),
  designation: opt(80),
  phone: opt(40),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address.')
    .max(200)
    .nullish()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v || null)),
  isPrimary: z.boolean(),
  active: z.boolean(),
});
const contactCreate = contactBody.extend({ isPrimary: z.boolean().default(false), active: z.boolean().default(true) });

const contactParams = z.object({ id: z.string().uuid(), contactId: z.string().uuid() });

export function registerCustomerRoutes(r: ApiRegistry) {
  r.add({
    method: 'get',
    path: '/customers',
    tag: 'Customers',
    summary: 'List and search customers',
    permission: 'customers.view',
    query: listQuery(['companyName', 'customerCode', 'createdAt', 'updatedAt'], 'companyName', {
      status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
      state: z.string().trim().max(80).optional(),
      hasGstin: z.enum(['true', 'false']).optional(),
    }),
    handler: async ({ query }) => {
      const where: Prisma.CustomerWhereInput = {
        ...(query.status ? { status: query.status } : {}),
        ...(query.state ? { state: { equals: query.state, mode: 'insensitive' } } : {}),
        ...(query.hasGstin ? (query.hasGstin === 'true' ? { gstin: { not: null } } : { gstin: null }) : {}),
        ...(query.search
          ? {
              OR: [
                { companyName: { contains: query.search, mode: 'insensitive' } },
                { customerCode: { contains: query.search, mode: 'insensitive' } },
                { city: { contains: query.search, mode: 'insensitive' } },
                { gstin: { contains: query.search, mode: 'insensitive' } },
                { contacts: { some: { name: { contains: query.search, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      };
      const [items, total] = await Promise.all([
        prisma.customer.findMany({
          where,
          orderBy: { [query.sortBy]: query.sortDir },
          include: { _count: { select: { contacts: true, quotations: true } }, contacts: { where: { isPrimary: true, active: true }, take: 1, select: { name: true } } },
          ...skipTake(query.page, query.pageSize),
        }),
        prisma.customer.count({ where }),
      ]);
      return toPage(
        items.map(({ contacts, _count, ...c }) => ({ ...c, primaryContact: contacts[0]?.name ?? null, contactCount: _count.contacts, quotationCount: _count.quotations })),
        total,
        query.page,
        query.pageSize,
      );
    },
  });

  r.add({
    method: 'get',
    path: '/customers/options',
    tag: 'Customers',
    summary: 'Active customers with contacts and default terms (for the quotation form)',
    permission: ['customers.view', 'quotations.create'],
    handler: async () =>
      prisma.customer.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { companyName: 'asc' },
        select: {
          id: true,
          customerCode: true,
          companyName: true,
          addressLine1: true,
          addressLine2: true,
          city: true,
          state: true,
          pincode: true,
          gstin: true,
          defaultPaymentTerms: true,
          defaultDeliveryTerms: true,
          contacts: { where: { active: true }, orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }], select: { id: true, name: true, designation: true, phone: true, email: true, isPrimary: true } },
        },
      }),
  });

  r.add({
    method: 'post',
    path: '/customers',
    tag: 'Customers',
    summary: 'Create a customer (the Customer ID is generated)',
    permission: 'customers.manage',
    status: 201,
    body: customerCreate.extend({ contacts: z.array(contactCreate).max(20).default([]) }),
    handler: async ({ body, user, ip }) => {
      const { contacts, ...data } = body;
      await assertNoDuplicate(data.companyName, data.gstin ?? null);
      return prisma.$transaction(async (tx) => {
        const customerCode = await allocateCustomerCode(tx);
        const created = await tx.customer.create({
          data: { ...data, customerCode, createdById: user.id, updatedById: user.id, contacts: { create: normalisePrimary(contacts).map((c) => ({ ...c, createdById: user.id, updatedById: user.id })) } },
          include: { contacts: true },
        });
        await audit.tx(tx, { actorId: user.id, action: 'customer.created', entity: 'customer', entityId: created.id, after: { customerCode, companyName: created.companyName, contacts: contacts.length }, ip });
        return created;
      });
    },
  });

  r.add({
    method: 'get',
    path: '/customers/:id',
    tag: 'Customers',
    summary: 'Customer details with contacts and quotation summary',
    permission: 'customers.view',
    params: idParam,
    handler: async ({ params, user }) => {
      const c = await prisma.customer.findUnique({ where: { id: params.id }, include: { contacts: { orderBy: [{ active: 'desc' }, { isPrimary: 'desc' }, { name: 'asc' }] } } });
      if (!c) throw notFound('Customer');
      const scope = { customerId: c.id, ...ownershipFilter(user) };
      const [byStatus, issuedValue, last] = await Promise.all([
        prisma.quotation.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
        prisma.quotation.aggregate({ where: { ...scope, status: 'ISSUED' }, _sum: { grandTotal: true } }),
        prisma.quotation.findFirst({ where: { ...scope, status: { not: 'DRAFT' } }, orderBy: { issuedAt: 'desc' }, select: { issuedAt: true } }),
      ]);
      const [createdBy, updatedBy] = await Promise.all([
        c.createdById ? prisma.user.findUnique({ where: { id: c.createdById }, select: { name: true } }) : null,
        c.updatedById ? prisma.user.findUnique({ where: { id: c.updatedById }, select: { name: true } }) : null,
      ]);
      return {
        ...c,
        createdByName: createdBy?.name ?? null,
        updatedByName: updatedBy?.name ?? null,
        stats: {
          byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
          openValue: (issuedValue._sum.grandTotal ?? new Prisma.Decimal(0)).toFixed(2),
          lastIssuedAt: last?.issuedAt ?? null,
        },
      };
    },
  });

  r.add({
    method: 'put',
    path: '/customers/:id',
    tag: 'Customers',
    summary: 'Update a customer',
    permission: 'customers.manage',
    params: idParam,
    body: customerBody.partial(),
    handler: async ({ params, body, user, ip }) => {
      const before = await prisma.customer.findUnique({ where: { id: params.id } });
      if (!before) throw notFound('Customer');
      if (body.companyName || body.gstin) await assertNoDuplicate(body.companyName ?? before.companyName, body.gstin === undefined ? before.gstin : body.gstin, params.id);
      const updated = await prisma.customer.update({ where: { id: params.id }, data: { ...body, updatedById: user.id } });
      const { updatedAt: _a, ...b } = before;
      const { updatedAt: _b, ...a } = updated;
      await audit.write({ actorId: user.id, action: body.status && body.status !== before.status ? `customer.${body.status === 'ACTIVE' ? 'activated' : 'deactivated'}` : 'customer.updated', entity: 'customer', entityId: params.id, ...diff(b, a), ip });
      return updated;
    },
  });

  r.add({
    method: 'get',
    path: '/customers/:id/contacts',
    tag: 'Customers',
    summary: 'Contact persons of a customer',
    permission: 'customers.view',
    params: idParam,
    handler: async ({ params }) => prisma.customerContact.findMany({ where: { customerId: params.id }, orderBy: [{ active: 'desc' }, { isPrimary: 'desc' }, { name: 'asc' }] }),
  });

  r.add({
    method: 'post',
    path: '/customers/:id/contacts',
    tag: 'Customers',
    summary: 'Add a contact person',
    permission: 'customers.manage',
    status: 201,
    params: idParam,
    body: contactCreate,
    handler: async ({ params, body, user, ip }) => {
      const customer = await prisma.customer.findUnique({ where: { id: params.id } });
      if (!customer) throw notFound('Customer');
      return prisma.$transaction(async (tx) => {
        if (body.isPrimary) await tx.customerContact.updateMany({ where: { customerId: params.id }, data: { isPrimary: false } });
        const c = await tx.customerContact.create({ data: { ...body, customerId: params.id, createdById: user.id, updatedById: user.id } });
        await audit.tx(tx, { actorId: user.id, action: 'customer.contact_added', entity: 'customer', entityId: params.id, after: { contactId: c.id, name: c.name }, ip });
        return c;
      });
    },
  });

  r.add({
    method: 'put',
    path: '/customers/:id/contacts/:contactId',
    tag: 'Customers',
    summary: 'Update or deactivate a contact person (contacts used on quotations are never deleted)',
    permission: 'customers.manage',
    params: contactParams,
    body: contactBody.partial(),
    handler: async ({ params, body, user, ip }) => {
      const before = await prisma.customerContact.findUnique({ where: { id: params.contactId } });
      if (!before || before.customerId !== params.id) throw notFound('Contact');
      return prisma.$transaction(async (tx) => {
        if (body.isPrimary) await tx.customerContact.updateMany({ where: { customerId: params.id, id: { not: params.contactId } }, data: { isPrimary: false } });
        const c = await tx.customerContact.update({ where: { id: params.contactId }, data: { ...body, updatedById: user.id } });
        await audit.tx(tx, { actorId: user.id, action: 'customer.contact_updated', entity: 'customer', entityId: params.id, ...diff(before, c), ip });
        return c;
      });
    },
  });

  r.add({
    method: 'get',
    path: '/customers/:id/quotations',
    tag: 'Customers',
    summary: 'Customer-wise quotation history',
    permission: 'customers.view',
    params: idParam,
    query: listQuery(['createdAt', 'quotationDate', 'grandTotal'], 'createdAt', { status: z.enum(['DRAFT', 'ISSUED', 'SUPERSEDED', 'CANCELLED', 'EXPIRED']).optional() }),
    handler: async ({ params, query, user }) => {
      const where = quotationWhere({ ...query, customerId: params.id }, ownershipFilter(user));
      const [items, total] = await Promise.all([
        prisma.quotation.findMany({
          where,
          orderBy: { [query.sortBy]: query.sortDir },
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            subject: true,
            quotationDate: true,
            validUntil: true,
            grandTotal: true,
            revisionNo: true,
            revisionOfId: true,
            createdAt: true,
            updatedAt: true,
            issuedAt: true,
            customer: { select: { id: true, customerCode: true, companyName: true } },
            template: { select: { id: true, code: true, name: true } },
            sender: { select: { id: true, name: true } },
            _count: { select: { items: true } },
          },
          ...skipTake(query.page, query.pageSize),
        }),
        prisma.quotation.count({ where }),
      ]);
      return toPage(items.map((q) => toListItem(q)), total, query.page, query.pageSize);
    },
  });
}

function normalisePrimary<T extends { isPrimary: boolean }>(contacts: T[]): T[] {
  let seen = false;
  return contacts.map((c, i) => {
    const primary = c.isPrimary && !seen ? true : !contacts.some((x) => x.isPrimary) && i === 0;
    if (primary) seen = true;
    return { ...c, isPrimary: primary };
  });
}

async function assertNoDuplicate(companyName: string, gstin: string | null, exceptId?: string) {
  const exclude = exceptId ? { id: { not: exceptId } } : {};
  if (gstin) {
    const g = await prisma.customer.findFirst({ where: { gstin, ...exclude } });
    if (g) throw new AppError('CONFLICT', `GSTIN ${gstin} already belongs to ${g.companyName} (${g.customerCode}).`, { fields: [{ path: 'gstin', message: 'Already used by another customer.' }] });
  }
  const n = await prisma.customer.findFirst({ where: { companyName: { equals: companyName, mode: 'insensitive' }, ...exclude } });
  if (n && !gstin) throw new AppError('CONFLICT', `A customer named ${n.companyName} already exists (${n.customerCode}). Add its GSTIN if this is a different branch.`, { fields: [{ path: 'companyName', message: 'Already exists.' }] });
}
