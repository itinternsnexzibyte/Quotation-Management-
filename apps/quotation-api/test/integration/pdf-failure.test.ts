import { beforeEach, describe, expect, it, vi } from 'vitest';

const failing = vi.hoisted(() => ({ on: true }));
vi.mock('../../src/templates/render', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/templates/render')>();
  return {
    ...real,
    renderQuotationPdf: vi.fn(async (...args: Parameters<typeof real.renderQuotationPdf>) => {
      if (failing.on) throw new Error('browser crashed');
      return real.renderQuotationPdf(...args);
    }),
  };
});

import { prisma } from '../../src/db';
import { login, quotationBody, resetDb, seedMasters, send } from '../helpers';

beforeEach(() => {
  failing.on = true;
});

describe('PDF generation failure', () => {
  it('keeps the quotation issued and regenerates the PDF from the snapshot later', async () => {
    const ids = await resetDb();
    const m = await seedMasters(ids.admin.id);
    const user = await login('user@test.local');
    const draft = await send.post(user, '/quotations', quotationBody(m));
    const issued = await send.post(user, `/quotations/${draft.body.id}/issue`);
    expect(issued.status).toBe(200);
    expect(issued.body.status).toBe('ISSUED');
    expect(issued.body.pdfError).toBeTruthy();
    expect(issued.body.hasPdf).toBe(false);

    expect((await user.get(`/quotations/${draft.body.id}/pdf`)).status).toBeGreaterThanOrEqual(500);

    failing.on = false;
    const pdf = await user.get(`/quotations/${draft.body.id}/pdf`).buffer(true);
    expect(pdf.status).toBe(200);
    const after = await prisma.quotation.findUniqueOrThrow({ where: { id: draft.body.id } });
    expect(after.pdfKey).toBeTruthy();
    expect(after.quotationNumber).toBe(issued.body.quotationNumber);
  });
});
