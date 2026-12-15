import { AppError, createTemplateEngine, renderPdf } from '@nexzi/server-core';
import { rupeesInWords } from './words';

/** Everything a template can show. Stored as the quotation's render snapshot when it is issued. */
export interface RenderData {
  quotation: {
    number: string;
    date: string;
    subject: string;
    reference: string | null;
    customerInquiry: string | null;
    deliveryTerms: string | null;
    paymentTerms: string | null;
    priceValidityDays: number | null;
    validUntil: string | null;
    additionalNotes: string | null;
    revisionNo: number;
  };
  company: { name: string; addressLines: string[]; gstin: string; phone: string; email: string; website: string };
  customer: { customerCode: string; companyName: string; addressLines: string[]; gstin: string | null; phone: string | null; email: string | null };
  contact: { name: string; designation: string | null; phone: string | null; email: string | null } | null;
  sender: { name: string; designation: string | null; phone: string | null; email: string; engineerCode: string | null };
  items: {
    lineNo: number;
    productCode: string;
    productName: string;
    description: string;
    packageSize: string;
    uom: 'LITRE' | 'KG';
    moq: string;
    quantity: string;
    listPrice: string;
    unitPrice: string;
    discountPercent: string;
    landingPrice: string;
    taxableAmount: string;
    gstRate: string;
    gstAmount: string;
    freightAmount: string;
    lineTotal: string;
  }[];
  totals: { subtotal: string; discountTotal: string; taxableTotal: string; gstTotal: string; freightTotal: string; roundOff: string; grandTotal: string };
  freightNotes: string[];
}

export interface TemplateVersionLike {
  layoutHtml: string;
  styles: string;
  fixedContent: unknown;
  assets: unknown;
  clientApproved: boolean;
}

const UOM_LABEL = { LITRE: 'Ltr', KG: 'Kg' } as const;
const FREIGHT_LABEL: Record<string, string> = { INCLUDED: 'Included in price', EXTRA_AT_ACTUALS: 'Extra at actuals' };

function formatDmy(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

function formatOrdinalDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getUTCDate();
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  const month = d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
  return `${day}${suffix} ${month} ${d.getUTCFullYear()}`;
}

const WATERMARK_CSS = `
.nx-watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 9999; }
.nx-watermark span { transform: rotate(-30deg); font: 700 44px/1.1 Arial, sans-serif; color: rgba(185, 28, 28, 0.13); text-align: center; letter-spacing: 3px; border: 4px solid rgba(185, 28, 28, 0.13); padding: 14px 28px; }
`;

/** Renders the full HTML document for a quotation. The same output feeds the preview and the PDF. */
export function renderQuotationHtml(version: TemplateVersionLike, data: RenderData, opts: { draft: boolean }): string {
  const hb = createTemplateEngine();
  let compiled: ReturnType<typeof hb.compile>;
  try {
    compiled = hb.compile(version.layoutHtml, { strict: false, noEscape: false });
  } catch (e) {
    throw new AppError('VALIDATION_ERROR', `The template layout has a syntax error: ${(e as Error).message.split('\n')[0]}`);
  }
  const t = data.totals;
  const firstGst = data.items[0]?.gstRate ? Number(data.items[0].gstRate) : 18;
  const gstTerms = firstGst > 0 ? `Extra ${Number.isInteger(firstGst) ? firstGst : firstGst.toFixed(2)}%` : 'Not applicable';
  const freightNoteLabels = data.freightNotes.map((n) => FREIGHT_LABEL[n] ?? n);
  const freightSummary = freightNoteLabels.length
    ? freightNoteLabels.join(', ')
    : Number(t.freightTotal) > 0
      ? `₹ ${t.freightTotal}`
      : 'FOC for 5 Barrels or more';
  const company = {
    ...data.company,
    name: 'S R ENGINEERS',
    addressLines: data.company.addressLines?.length
      ? data.company.addressLines
      : ['Plot No. 29, IInd Floor, Phase II, Paigha Colony, S.P. Road, Secunderabad, Telangana, India. 500003'],
  };
  const context = {
    ...data,
    company,
    companyAddressLine: company.addressLines.join(', '),
    dateDmy: formatDmy(data.quotation.date),
    validUntilLong: formatOrdinalDate(data.quotation.validUntil),
    gstTerms,
    freightSummary,
    items: data.items.map((i) => ({ ...i, uomLabel: UOM_LABEL[i.uom] })),
    totals: { ...t, hasDiscount: Number(t.discountTotal) !== 0, hasFreight: Number(t.freightTotal) !== 0, hasRoundOff: Number(t.roundOff) !== 0 },
    amountInWords: rupeesInWords(t.grandTotal),
    freightNoteLabels,
    fixed: (version.fixedContent ?? {}) as Record<string, string>,
    assets: (version.assets ?? {}) as Record<string, string>,
  };
  let body: string;
  try {
    body = compiled(context, { allowProtoPropertiesByDefault: false, allowProtoMethodsByDefault: false });
  } catch (e) {
    throw new AppError('VALIDATION_ERROR', `The template could not be rendered: ${(e as Error).message.split('\n')[0]}`);
  }
  const marks = [opts.draft ? 'DRAFT — NOT ISSUED' : null, version.clientApproved ? null : 'PROVISIONAL LAYOUT<br/>NOT CLIENT-APPROVED'].filter(Boolean);
  const watermark = marks.length ? `<div class="nx-watermark"><span>${marks.join('<br/>')}</span></div>` : '';
  // The styles are administrator-authored; strip anything that could close the style element.
  const styles = version.styles.replace(/<\/?style/gi, '');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><title>${hb.escapeExpression(data.quotation.number)}</title><style>${styles}${marks.length ? WATERMARK_CSS : ''}</style></head><body>${watermark}${body}</body></html>`;
}

export async function renderQuotationPdf(version: TemplateVersionLike, data: RenderData, opts: { draft: boolean }): Promise<Buffer> {
  const html = renderQuotationHtml(version, data, opts);
  // Page size and margins come from the template's own @page rule, so the PDF matches the layout.
  // No extra header or footer is added: the template alone defines the printed page.
  return renderPdf(html, { format: 'A4', preferCssPageSize: true });
}

/** Clearly fictitious data for previewing a template before any quotation exists. */
export function sampleRenderData(company: RenderData['company']): RenderData {
  return {
    quotation: {
      number: 'SAMPLE-0001',
      date: new Date().toISOString().slice(0, 10),
      subject: 'Sample subject (template preview)',
      reference: 'Sample reference',
      customerInquiry: 'Sample customer inquiry text',
      deliveryTerms: 'Sample delivery terms',
      paymentTerms: 'Sample payment terms',
      priceValidityDays: 30,
      validUntil: null,
      additionalNotes: null,
      revisionNo: 0,
    },
    company,
    customer: { customerCode: 'SAMPLE', companyName: 'Sample Customer (preview only)', addressLines: ['Sample address line'], gstin: null, phone: null, email: null },
    contact: { name: 'Sample Contact', designation: 'Purchase', phone: null, email: null },
    sender: { name: 'Sample Sender', designation: 'Sales', phone: null, email: 'sender@example.invalid', engineerCode: null },
    items: [
      { lineNo: 1, productCode: 'SAMPLE-1', productName: 'Sample product', description: 'Sample description', packageSize: '20', uom: 'LITRE', moq: '1', quantity: '2', listPrice: '1000.00', unitPrice: '1000.00', discountPercent: '0.00', landingPrice: '1000.00', taxableAmount: '2000.00', gstRate: '18.00', gstAmount: '360.00', freightAmount: '0.00', lineTotal: '2360.00' },
    ],
    totals: { subtotal: '2000.00', discountTotal: '0.00', taxableTotal: '2000.00', gstTotal: '360.00', freightTotal: '0.00', roundOff: '0.00', grandTotal: '2360.00' },
    freightNotes: [],
  };
}
