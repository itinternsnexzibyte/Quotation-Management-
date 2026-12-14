/**
 * PROVISIONAL starter layouts for the Castrol and Tegutec templates.
 *
 * The client's approved quotation formats have not been received yet (specification section 15,
 * item 1). These layouts exist only so the template engine, placeholders, repeating rows, preview
 * and PDF pipeline can be built and tested end to end. They are NOT the client's formats:
 *   - every rendering of an unapproved version carries a "PROVISIONAL LAYOUT" watermark;
 *   - fixed wording is left as bracketed placeholders instead of invented text;
 *   - an administrator replaces the HTML/CSS and fixed wording with the approved originals in
 *     Templates, then marks the version client-approved after written sign-off.
 */

export const PLACEHOLDER_REFERENCE = [
  { key: 'quotation.number', note: 'Customer-facing quotation number (shown as DRAFT until issued)' },
  { key: 'quotation.date', note: 'Quotation date — use {{date quotation.date}}' },
  { key: 'quotation.subject / reference / customerInquiry', note: 'User-entered text' },
  { key: 'quotation.deliveryTerms / paymentTerms', note: 'Commercial terms' },
  { key: 'quotation.priceValidityDays / validUntil', note: 'Price validity' },
  { key: 'quotation.revisionNo', note: 'Revision number (0 for the original)' },
  { key: 'company.name / addressLines / gstin / phone / email / website', note: 'Company details from Settings' },
  { key: 'customer.companyName / addressLines / gstin / customerCode', note: 'Customer snapshot' },
  { key: 'contact.name / designation / phone / email', note: 'Kind Attention' },
  { key: 'sender.name / designation / phone / email / engineerCode', note: 'Salesperson' },
  { key: '#each items', note: 'Repeating product rows: lineNo, productCode, productName, description, packageSize, uom, quantity, moq, listPrice, unitPrice, discountPercent, landingPrice, taxableAmount, gstRate, gstAmount, freightAmount, lineTotal' },
  { key: 'totals.subtotal / discountTotal / taxableTotal / gstTotal / freightTotal / roundOff / grandTotal', note: 'Server-calculated totals — use {{money …}}' },
  { key: 'amountInWords', note: 'Grand total in words (Indian system)' },
  { key: 'freightNotes', note: 'Freight modes with no amount (INCLUDED, EXTRA_AT_ACTUALS)' },
  { key: 'fixed.<block>', note: 'Fixed wording blocks defined on the template version' },
  { key: 'assets.logo', note: 'Logo image (data URI) uploaded on the template version' },
  { key: 'Helpers', note: '{{money v}}, {{qty v}}, {{date v}}, {{nl2br v}}, {{#if …}}, {{#each …}}' },
];

const STYLES = `
@page { size: A4; margin: 14mm 12mm 18mm 12mm; }
* { box-sizing: border-box; }
body { font-family: 'DejaVu Sans', 'Segoe UI', Arial, sans-serif; font-size: 10.5px; color: #111827; margin: 0; }
.q-head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid var(--brand); padding-bottom: 10px; }
.q-company h1 { margin: 0 0 4px; font-size: 16px; color: var(--brand); }
.q-company p { margin: 1px 0; color: #374151; }
.q-logo { max-height: 56px; max-width: 200px; margin-bottom: 6px; }
.q-title { text-align: right; }
.q-title h2 { margin: 0 0 6px; font-size: 20px; letter-spacing: 2px; color: var(--brand); }
.q-meta td { padding: 1px 0 1px 10px; text-align: right; }
.q-meta td:first-child { color: #6b7280; }
.q-to { display: flex; justify-content: space-between; gap: 24px; margin: 14px 0 10px; }
.q-to .label { color: #6b7280; font-size: 9.5px; text-transform: uppercase; letter-spacing: 1px; }
.q-to p { margin: 1px 0; }
.q-lines p { margin: 3px 0; }
.q-lines b { display: inline-block; min-width: 110px; }
.q-intro { margin: 10px 0; }
table.q-items { width: 100%; border-collapse: collapse; margin-top: 8px; }
table.q-items th { background: var(--brand); color: #fff; font-weight: 600; padding: 5px 4px; font-size: 9.5px; text-align: left; }
table.q-items td { border-bottom: 1px solid #e5e7eb; padding: 5px 4px; vertical-align: top; }
table.q-items tr { page-break-inside: avoid; }
table.q-items thead { display: table-header-group; }
.num { text-align: right; white-space: nowrap; }
.desc { color: #4b5563; font-size: 9.5px; margin-top: 2px; }
.q-summary { display: flex; justify-content: space-between; gap: 24px; margin-top: 10px; page-break-inside: avoid; }
.q-words { flex: 1; font-style: italic; color: #374151; padding-top: 4px; }
table.q-totals { border-collapse: collapse; min-width: 240px; }
table.q-totals td { padding: 3px 6px; }
table.q-totals tr.grand td { border-top: 2px solid var(--brand); font-weight: 700; font-size: 12px; color: var(--brand); }
.q-section { margin-top: 14px; page-break-inside: avoid; }
.q-section h3 { font-size: 11px; margin: 0 0 4px; color: var(--brand); text-transform: uppercase; letter-spacing: 1px; }
.q-terms td { padding: 2px 8px 2px 0; vertical-align: top; }
.q-terms td:first-child { color: #6b7280; white-space: nowrap; }
.q-sign { margin-top: 26px; page-break-inside: avoid; }
.q-sign .for { font-weight: 600; }
.q-sign .space { height: 34px; }
.q-footer { margin-top: 18px; border-top: 1px solid #e5e7eb; padding-top: 6px; color: #6b7280; font-size: 9px; text-align: center; }
.placeholder { color: #b45309; }
`;

const LAYOUT = `
<div class="q-head">
  <div class="q-company">
    {{#if assets.logo}}<img class="q-logo" src="{{assets.logo}}" alt="" />{{/if}}
    <h1>{{#if company.name}}{{company.name}}{{else}}<span class="placeholder">[Company name — set in Settings]</span>{{/if}}</h1>
    {{#each company.addressLines}}<p>{{this}}</p>{{/each}}
    {{#if company.gstin}}<p>GSTIN: {{company.gstin}}</p>{{/if}}
    {{#if company.phone}}<p>Phone: {{company.phone}}</p>{{/if}}
    {{#if company.email}}<p>{{company.email}}{{#if company.website}} · {{company.website}}{{/if}}</p>{{/if}}
  </div>
  <div class="q-title">
    <h2>QUOTATION</h2>
    <table class="q-meta">
      <tr><td>Quotation No.</td><td><b>{{quotation.number}}</b></td></tr>
      <tr><td>Date</td><td>{{date quotation.date}}</td></tr>
      {{#if quotation.revisionNo}}<tr><td>Revision</td><td>{{quotation.revisionNo}}</td></tr>{{/if}}
      {{#if quotation.validUntil}}<tr><td>Valid until</td><td>{{date quotation.validUntil}}</td></tr>{{/if}}
    </table>
  </div>
</div>

<div class="q-to">
  <div>
    <div class="label">To</div>
    <p><b>{{customer.companyName}}</b></p>
    {{#each customer.addressLines}}<p>{{this}}</p>{{/each}}
    {{#if customer.gstin}}<p>GSTIN: {{customer.gstin}}</p>{{/if}}
  </div>
  <div class="q-lines">
    {{#if contact.name}}<p><b>Kind Attention</b>{{contact.name}}{{#if contact.designation}}, {{contact.designation}}{{/if}}</p>{{/if}}
    <p><b>Subject</b>{{quotation.subject}}</p>
    {{#if quotation.reference}}<p><b>Reference</b>{{quotation.reference}}</p>{{/if}}
    {{#if quotation.customerInquiry}}<p><b>Your inquiry</b>{{nl2br quotation.customerInquiry}}</p>{{/if}}
  </div>
</div>

{{#if fixed.salutation}}<p class="q-intro">{{nl2br fixed.salutation}}</p>{{/if}}
{{#if fixed.introduction}}<p class="q-intro">{{nl2br fixed.introduction}}</p>{{/if}}

<table class="q-items">
  <thead>
    <tr>
      <th style="width:4%">#</th>
      <th style="width:30%">Product &amp; description</th>
      <th class="num" style="width:8%">Pack</th>
      <th class="num" style="width:8%">Qty</th>
      <th class="num" style="width:10%">List price</th>
      <th class="num" style="width:7%">Disc %</th>
      <th class="num" style="width:10%">Landing price</th>
      <th class="num" style="width:7%">GST %</th>
      <th class="num" style="width:16%">Amount</th>
    </tr>
  </thead>
  <tbody>
    {{#each items}}
    <tr>
      <td>{{lineNo}}</td>
      <td><b>{{productName}}</b> <span class="desc">({{productCode}})</span><div class="desc">{{nl2br description}}</div></td>
      <td class="num">{{qty packageSize}} {{uomLabel}}</td>
      <td class="num">{{qty quantity}}</td>
      <td class="num">{{money listPrice}}</td>
      <td class="num">{{money discountPercent}}</td>
      <td class="num">{{money landingPrice}}</td>
      <td class="num">{{money gstRate}}</td>
      <td class="num">{{money taxableAmount}}</td>
    </tr>
    {{/each}}
  </tbody>
</table>

<div class="q-summary">
  <div class="q-words">{{amountInWords}}</div>
  <table class="q-totals">
    <tr><td>Subtotal</td><td class="num">{{money totals.subtotal}}</td></tr>
    {{#if totals.hasDiscount}}<tr><td>Discount</td><td class="num">− {{money totals.discountTotal}}</td></tr>{{/if}}
    <tr><td>Taxable value</td><td class="num">{{money totals.taxableTotal}}</td></tr>
    <tr><td>GST</td><td class="num">{{money totals.gstTotal}}</td></tr>
    {{#if totals.hasFreight}}<tr><td>Freight</td><td class="num">{{money totals.freightTotal}}</td></tr>{{/if}}
    {{#if totals.hasRoundOff}}<tr><td>Round off</td><td class="num">{{money totals.roundOff}}</td></tr>{{/if}}
    <tr class="grand"><td>Grand total (₹)</td><td class="num">{{money totals.grandTotal}}</td></tr>
  </table>
</div>

<div class="q-section">
  <h3>Commercial terms</h3>
  <table class="q-terms">
    {{#if quotation.deliveryTerms}}<tr><td>Delivery / Freight</td><td>{{nl2br quotation.deliveryTerms}}</td></tr>{{/if}}
    {{#each freightNoteLabels}}<tr><td>Freight</td><td>{{this}}</td></tr>{{/each}}
    {{#if quotation.paymentTerms}}<tr><td>Payment terms</td><td>{{nl2br quotation.paymentTerms}}</td></tr>{{/if}}
    {{#if quotation.priceValidityDays}}<tr><td>Price validity</td><td>{{quotation.priceValidityDays}} days{{#if quotation.validUntil}} (until {{date quotation.validUntil}}){{/if}}</td></tr>{{/if}}
  </table>
</div>

{{#if fixed.terms}}
<div class="q-section">
  <h3>Terms &amp; conditions</h3>
  <div>{{nl2br fixed.terms}}</div>
</div>
{{/if}}

{{#if quotation.additionalNotes}}
<div class="q-section"><h3>Notes</h3><div>{{nl2br quotation.additionalNotes}}</div></div>
{{/if}}

<div class="q-sign">
  {{#if fixed.closing}}<p>{{nl2br fixed.closing}}</p>{{/if}}
  <p class="for">For {{#if company.name}}{{company.name}}{{else}}[Company name]{{/if}}</p>
  <div class="space"></div>
  <p><b>{{sender.name}}</b>{{#if sender.designation}}<br/>{{sender.designation}}{{/if}}{{#if sender.phone}}<br/>{{sender.phone}}{{/if}}{{#if sender.email}}<br/>{{sender.email}}{{/if}}</p>
</div>

{{#if fixed.footer}}<div class="q-footer">{{nl2br fixed.footer}}</div>{{/if}}
`;

const placeholders = (brand: string) => ({
  salutation: `[Salutation — copy exactly from the approved ${brand} quotation]`,
  introduction: `[Introductory paragraph — copy exactly from the approved ${brand} quotation]`,
  terms: `[Standard terms & conditions — copy exactly from the approved ${brand} quotation]`,
  closing: `[Closing line — copy exactly from the approved ${brand} quotation]`,
  footer: `[Footer — copy exactly from the approved ${brand} quotation]`,
});

export const DEFAULT_TEMPLATES = [
  {
    code: 'CASTROL',
    name: 'Castrol',
    description: 'Castrol quotation format. Provisional starter layout until the approved original is received.',
    layoutHtml: LAYOUT,
    styles: `:root { --brand: #1f2937; }\n${STYLES}`,
    fixedContent: placeholders('Castrol'),
  },
  {
    code: 'TEGUTEC',
    name: 'Tegutec',
    description: 'Tegutec quotation format. Provisional starter layout until the approved original is received.',
    layoutHtml: LAYOUT,
    styles: `:root { --brand: #1f2937; }\n${STYLES}`,
    fixedContent: placeholders('Tegutec'),
  },
];

export const FIXED_BLOCKS = ['salutation', 'introduction', 'terms', 'closing', 'footer'] as const;
