'use client';
import { formatMoney, formatQty } from '@nexzi/ui';

export interface TableColumnConfig {
  id: string;
  label: string;
  width: number; // percentage
  custom?: boolean;
}

export interface TableStyleConfig {
  fontSize: number; // px (9–16)
  cellPadding: number; // px (3–14)
  tableWidth: number; // percentage (70–100)
  columns: TableColumnConfig[];
}

export const DEFAULT_TABLE_CONFIG: TableStyleConfig = {
  fontSize: 11.5,
  cellPadding: 7,
  tableWidth: 100,
  columns: [
    { id: 'sno', label: 'S.No.', width: 7 },
    { id: 'enquiry', label: 'Your Enquiry', width: 26 },
    { id: 'recommendation', label: 'Our Recommendation', width: 21 },
    { id: 'hsn', label: 'HSN Code', width: 10 },
    { id: 'pack', label: 'Pack Size/MOQ', width: 11 },
    { id: 'qty', label: 'Indent Qty', width: 10 },
    { id: 'price', label: 'Unit Price per Ltr/Kg', width: 15 },
  ],
};

export interface LivePreviewLine {
  lineNo: number;
  productCode: string;
  productName: string;
  description: string;
  packageSize: string;
  uom: 'LITRE' | 'KG';
  quantity: string;
  unitPrice: string;
  gstRate?: string;
  customValues?: Record<string, string>;
}

export interface LivePreviewProps {
  quotationNumber: string;
  quotationDate: string;
  customerName: string;
  customerAddressLines: string[];
  customerGstin?: string | null;
  contactName?: string;
  contactDesignation?: string | null;
  subject: string;
  reference: string;
  customerInquiry: string;
  deliveryTerms: string;
  paymentTerms: string;
  priceValidityDays: string;
  additionalNotes: string;
  senderName: string;
  senderPhone?: string | null;
  senderEmail?: string | null;
  lines: LivePreviewLine[];
  freightSummary?: string;
  tableConfig: TableStyleConfig;
}

function formatDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso || '—';
}

function formatValidUntil(isoDate: string, daysStr: string): string {
  const days = Number(daysStr);
  if (!days || !isoDate) return '30 days from quotation date';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return `${days} days from quotation date`;
  d.setUTCDate(d.getUTCDate() + days);
  const day = d.getUTCDate();
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  const month = d.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
  return `Upto ${day}${suffix} ${month} ${d.getUTCFullYear()}`;
}

/**
 * Instant, zero-latency live preview of the official S R ENGINEERS A4 quotation sheet.
 * Updates on every keystroke and reflects custom table size, column names, and column widths immediately.
 */
export function LiveQuotationPreview({
  quotationNumber,
  quotationDate,
  customerName,
  customerAddressLines,
  customerGstin,
  contactName,
  contactDesignation,
  subject,
  reference,
  customerInquiry,
  deliveryTerms,
  paymentTerms,
  priceValidityDays,
  additionalNotes,
  senderName,
  senderPhone,
  senderEmail,
  lines,
  freightSummary,
  tableConfig,
}: LivePreviewProps) {
  const firstGst = lines[0]?.gstRate ? Number(lines[0].gstRate) : 18;
  const gstTerms = firstGst > 0 ? `Extra ${Number.isInteger(firstGst) ? firstGst : firstGst.toFixed(2)}%` : 'Extra 18%';
  const totalColWidth = tableConfig.columns.reduce((sum, c) => sum + (c.width > 0 ? c.width : 1), 0) || 100;

  return (
    <div
      className="relative mx-auto flex w-full flex-col overflow-hidden bg-white text-[#111111] shadow-[0_20px_50px_-20px_rgb(33_7_16/0.45)] ring-1 ring-accent/35"
      style={{
        fontFamily: "'Times New Roman', Georgia, serif",
        minHeight: '780px',
      }}
    >
      {/* Letterhead */}
      <div className="px-6 pt-5 pb-1.5 text-center">
        <h2 className="m-0 text-[24px] font-bold uppercase tracking-[1.4px] text-[#c01f28] leading-tight">S R ENGINEERS</h2>
        <p className="mt-1 text-[9.5px] font-semibold text-[#1f1f1f]">
          Plot No. 29, IInd Floor, Phase II, Paigha Colony, S.P. Road, Secunderabad, Telangana, India. 500003
        </p>
        <div
          className="mt-2 h-[4px] w-full"
          style={{ background: 'linear-gradient(90deg, #c01f28 0%, #d43823 45%, #e87722 100%)' }}
        />
      </div>

      {/* Body */}
      <div className="flex-1 px-8 py-3.5 text-[11.5px] leading-[1.45]">
        <p className="mb-1.5">
          <span className="font-bold underline">Ref:</span> {quotationNumber || 'DRAFT'}
        </p>
        <p className="mb-2.5">
          <span className="font-bold underline">Date:</span> {formatDmy(quotationDate)}
        </p>

        <div className="mb-2.5 font-bold leading-[1.38]">
          <p>To,</p>
          <p className="mt-1.5">M/s. {customerName || <span className="font-normal italic text-[#999]">Select a customer…</span>}</p>
          {customerAddressLines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          {customerGstin && <p className="text-[10px] font-normal">GSTIN: {customerGstin}</p>}
        </div>

        {contactName && (
          <p className="mb-2 font-bold">
            Kind Attn: {contactName}
            {contactDesignation ? `, ${contactDesignation}` : ''}
          </p>
        )}

        <div className="mb-2.5 space-y-0.5">
          <p>
            <span className="font-bold underline">Sub:</span>{' '}
            {subject || <span className="italic text-[#999]">Enter quotation subject…</span>}
          </p>
          {reference && (
            <p>
              <span className="font-bold underline">Ref:</span> {reference}
            </p>
          )}
        </div>

        <p className="mb-1.5">Dear Sir,</p>
        <p className="mb-2.5">
          We thank you for your enquiry, we are giving our prices for the supply of the same below for your kind perusal with an alternate option as discussed:
        </p>

        {/* Editable-Size & Editable-Column Bordered Table with S R GROUP Watermark */}
        <div
          className="relative my-2.5 overflow-hidden border-[1.5px] border-[#111111] bg-white"
          style={{ width: `${Math.min(100, Math.max(60, tableConfig.tableWidth))}%`, marginInline: 'auto' }}
        >
          {/* S R GROUP Watermark */}
          <div className="pointer-events-none absolute inset-0 z-[1] flex flex-col items-center justify-center px-3 text-center" aria-hidden>
            <span className="font-sans text-[42px] font-extrabold tracking-[3px] text-black/[0.12] leading-none">S R GROUP</span>
            <span className="mt-4 font-serif text-[13px] italic font-semibold text-black/[0.14]">
              Over 5 Decades of Trust, Committed to the Future...
            </span>
          </div>

          <table
            className="relative z-[2] w-full table-fixed border-collapse"
            style={{ fontSize: `${tableConfig.fontSize}px` }}
          >
            <thead>
              <tr>
                {tableConfig.columns.map((col, idx) => (
                  <th
                    key={col.id}
                    style={{
                      width: `${((col.width > 0 ? col.width : 1) / totalColWidth) * 100}%`,
                      padding: `${tableConfig.cellPadding}px 4px`,
                    }}
                    className={`border-b border-[#111111] bg-[#f4dfcc]/95 text-center font-bold italic leading-tight text-[#111111] ${idx < tableConfig.columns.length - 1 ? 'border-r border-[#111111]' : ''}`}
                  >
                    {col.label || '—'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr>
                  <td
                    colSpan={tableConfig.columns.length}
                    style={{ padding: `${tableConfig.cellPadding + 6}px 8px` }}
                    className="border-b border-[#111111] text-center italic text-[#888]"
                  >
                    Add products on the left to see them here live…
                  </td>
                </tr>
              ) : (
                lines.map((line) => (
                  <tr key={line.lineNo}>
                    {tableConfig.columns.map((col, idx) => {
                      const borderRight = idx < tableConfig.columns.length - 1 ? 'border-r border-[#111111]' : '';
                      const pad = { padding: `${tableConfig.cellPadding}px 4px` };
                      const uom = line.uom === 'LITRE' ? 'Ltr' : 'Kg';
                      let content: React.ReactNode = '—';
                      if (col.id === 'sno') content = line.lineNo;
                      else if (col.id === 'enquiry') content = customerInquiry.trim() || line.description || '—';
                      else if (col.id === 'recommendation') content = line.productName || '—';
                      else if (col.id === 'hsn') content = line.productCode || '—';
                      else if (col.id === 'pack') content = line.packageSize ? `${formatQty(line.packageSize)} ${uom}` : '—';
                      else if (col.id === 'qty') content = line.quantity ? `${formatQty(line.quantity)} ${uom}` : '—';
                      else if (col.id === 'price') content = line.unitPrice ? `₹ ${formatMoney(line.unitPrice)}` : '—';
                      else content = line.customValues?.[col.id]?.trim() || '—';
                      return (
                        <td
                          key={col.id}
                          style={pad}
                          className={`border-b border-[#111111] bg-transparent text-center align-middle break-words leading-snug ${borderRight} ${col.id === 'price' ? 'whitespace-nowrap font-semibold' : ''}`}
                        >
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Integrated Terms & Conditions */}
          <div className="relative z-[2] border-b border-[#111111] bg-[#f4dfcc]/95 px-2.5 py-1 text-[10.5px] font-bold text-[#111111]">
            Terms &amp; Conditions
          </div>
          <table className="relative z-[2] w-full border-collapse text-[10px]">
            <tbody>
              <tr>
                <td className="w-[105px] px-2.5 py-0.5 font-bold whitespace-nowrap">GST</td>
                <td className="px-2 py-0.5">{gstTerms}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-0.5 font-bold whitespace-nowrap">Delivery</td>
                <td className="px-2 py-0.5 whitespace-pre-line">{deliveryTerms.trim() || 'Ex-stock'}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-0.5 font-bold whitespace-nowrap">Freight</td>
                <td className="px-2 py-0.5">{freightSummary || 'FOC for 5 Barrels or more'}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-0.5 font-bold whitespace-nowrap">Payment Terms</td>
                <td className="px-2 py-0.5 whitespace-pre-line">{paymentTerms.trim() || '100% against Proforma Invoice'}</td>
              </tr>
              <tr>
                <td className="px-2.5 py-0.5 pb-1.5 font-bold whitespace-nowrap">Price Validity</td>
                <td className="px-2 py-0.5 pb-1.5">{formatValidUntil(quotationDate, priceValidityDays)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {additionalNotes.trim() && (
          <p className="my-2 text-[10.5px] whitespace-pre-line">
            <strong>Note:</strong> {additionalNotes}
          </p>
        )}

        <div className="my-3 space-y-1.5">
          <p>We appreciate your patronage and promise to consistently deliver high-quality services.</p>
          <p>We eagerly await your valued order.</p>
        </div>

        <div className="mt-4 space-y-0.5">
          <p className="font-bold">For S R Engineers,</p>
          <p>{senderName || 'Admin'}</p>
          {(senderPhone || senderEmail) && <p>{senderPhone || senderEmail}</p>}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto bg-white pb-3 pt-1">
        <div
          className="mb-2 h-[4px] w-full"
          style={{ background: 'linear-gradient(90deg, #c01f28 0%, #d43823 45%, #e87722 100%)' }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1.5 font-sans" aria-hidden>
          <span className="rounded-[2px] bg-[#e86c3a] px-1.5 py-0.5 text-[9px] font-black tracking-wide text-white">BAHCO</span>
          <span className="text-[9px] font-black leading-none text-[#1b365d]">
            MESSER<span className="block text-[5.5px] font-bold text-[#c01f28]">Cutting Systems</span>
          </span>
          <span className="text-[10.5px] font-black leading-none text-[#c01f28]">
            GROZ<span className="block text-right text-[5.5px] font-bold text-[#111]">Tools to Trust</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[13px] font-black italic text-[#c01f28]">
            <span className="inline-block h-3 w-3 rounded-full border-[1.5px] border-[#c01f28] bg-[#00843d]" />
            Castrol
          </span>
          <span className="text-[10px] font-black text-[#005596]">TaeguTec</span>
          <span className="text-[10.5px] font-black italic leading-none text-[#5b1d24]">
            ewac<span className="block text-right text-[5.5px] font-bold not-italic text-[#333]">Welding Alloys</span>
          </span>
          <span className="text-[13px] font-black italic tracking-wide text-[#c01f28]">ITW</span>
        </div>
        <p className="px-4 text-center text-[10px] text-[#111111]">
          engineers@srgroup.in | Tel: (040) 2790 6209, 2790 6407, 2790 5312 | www.srgroup.in
        </p>
      </div>
    </div>
  );
}
