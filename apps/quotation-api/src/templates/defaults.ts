/**
 * Approved S R ENGINEERS quotation layouts for Castrol and Tegutec templates.
 * Matches the official S R ENGINEERS letterhead, peach-header table, S R GROUP watermark,
 * integrated Terms & Conditions block, signature block, and partner-logo footer.
 */

export const PLACEHOLDER_REFERENCE = [
  { key: 'quotation.number', note: 'Customer-facing quotation number (shown as DRAFT until issued)' },
  { key: 'quotation.date', note: 'Quotation date — use {{date quotation.date}} or {{dateDmy}}' },
  { key: 'quotation.subject / reference / customerInquiry', note: 'User-entered text' },
  { key: 'quotation.deliveryTerms / paymentTerms', note: 'Commercial terms' },
  { key: 'quotation.priceValidityDays / validUntil', note: 'Price validity' },
  { key: 'quotation.revisionNo', note: 'Revision number (0 for the original)' },
  { key: 'company.name / addressLines / gstin / phone / email / website', note: 'Company details (S R ENGINEERS)' },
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
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #ffffff; color: #111111; font-family: 'Times New Roman', Georgia, 'DejaVu Serif', serif; font-size: 13px; line-height: 1.45; }
.sr-page { position: relative; min-height: 297mm; width: 210mm; margin: 0 auto; padding: 14mm 0 28mm 0; display: flex; flex-direction: column; background: #ffffff; }

/* Letterhead */
.sr-header { text-align: center; padding: 0 14mm 8px 14mm; }
.sr-company-name { margin: 0; font-family: 'Times New Roman', Georgia, serif; font-size: 32px; font-weight: 700; letter-spacing: 1.5px; color: #c01f28; line-height: 1.1; text-transform: uppercase; }
.sr-address { margin: 4px 0 0 0; font-size: 11.5px; color: #1f1f1f; font-weight: 600; letter-spacing: 0.1px; }
.sr-stripe { width: 100%; height: 4.5px; background: linear-gradient(90deg, #c01f28 0%, #d43823 45%, #e87722 100%); margin-top: 6px; }

/* Body content */
.sr-body { flex: 1; padding: 14px 20mm 16px 20mm; }
.sr-meta-line { margin: 0 0 10px 0; font-size: 13.5px; }
.sr-label-ul { font-weight: 700; text-decoration: underline; }
.sr-to { margin: 12px 0 14px 0; font-size: 13.5px; font-weight: 700; line-height: 1.4; }
.sr-to p { margin: 0; }
.sr-attn { margin: 0 0 12px 0; font-size: 13.5px; font-weight: 700; }
.sr-subref { margin: 0 0 14px 0; font-size: 13.5px; line-height: 1.45; }
.sr-subref p { margin: 0 0 2px 0; }
.sr-salutation { margin: 14px 0 8px 0; font-size: 13.5px; }
.sr-intro { margin: 0 0 12px 0; font-size: 13.5px; line-height: 1.45; }

/* Bordered Quotation Table + Integrated Terms & Watermark */
.sr-table-wrap { position: relative; border: 1.5px solid #111111; margin: 10px 0 14px 0; background: #ffffff; overflow: hidden; }
.sr-bg-watermark { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; z-index: 1; text-align: center; padding: 12px; }
.sr-bg-watermark .wm-main { font-family: Arial, 'DejaVu Sans', sans-serif; font-size: 56px; font-weight: 800; letter-spacing: 4px; color: rgba(17, 17, 17, 0.14); line-height: 1.05; }
.sr-bg-watermark .wm-sub { font-family: Georgia, 'Times New Roman', serif; font-size: 17px; font-style: italic; font-weight: 600; color: rgba(17, 17, 17, 0.16); margin-top: 22px; letter-spacing: 0.3px; }

table.sr-items { position: relative; z-index: 2; width: 100%; border-collapse: collapse; font-size: 12px; }
table.sr-items th { background: rgba(244, 223, 204, 0.94); color: #111111; font-weight: 700; font-style: italic; text-align: center; padding: 7px 5px; border-bottom: 1px solid #111111; border-right: 1px solid #111111; line-height: 1.25; }
table.sr-items th:last-child { border-right: 0; }
table.sr-items td { padding: 8px 6px; border-bottom: 1px solid #111111; border-right: 1px solid #111111; text-align: center; vertical-align: middle; background: transparent; line-height: 1.35; }
table.sr-items td:last-child { border-right: 0; }
table.sr-items td.price-cell { white-space: nowrap; font-weight: 600; }
table.sr-items tr { page-break-inside: avoid; }
table.sr-items thead { display: table-header-group; }

/* Integrated Terms & Conditions inside the same bordered box */
.sr-tc-head { position: relative; z-index: 2; background: rgba(244, 223, 204, 0.94); border-bottom: 1px solid #111111; padding: 5px 8px; font-size: 12px; font-weight: 700; color: #111111; }
table.sr-tc { position: relative; z-index: 2; width: 100%; border-collapse: collapse; font-size: 11.5px; }
table.sr-tc td { padding: 2.5px 8px; vertical-align: top; line-height: 1.35; }
table.sr-tc td:first-child { width: 122px; font-weight: 700; white-space: nowrap; }

.sr-notes { margin: 8px 0 10px 0; font-size: 12px; color: #222222; }
.sr-closing { margin: 12px 0 22px 0; font-size: 13.5px; line-height: 1.55; page-break-inside: avoid; }
.sr-closing p { margin: 0 0 8px 0; }
.sr-sign { margin-top: 18px; font-size: 13.5px; line-height: 1.65; page-break-inside: avoid; }
.sr-sign .for-co { font-weight: 700; margin-bottom: 6px; }
.sr-sign p { margin: 0 0 4px 0; }

/* Footer pinned to bottom of page */
.sr-footer { position: absolute; left: 0; right: 0; bottom: 0; padding: 0 0 8mm 0; background: #ffffff; }
.sr-footer-stripe { width: 100%; height: 5px; background: linear-gradient(90deg, #c01f28 0%, #d43823 45%, #e87722 100%); margin-bottom: 8px; }
.sr-brands { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 10mm 6px 10mm; font-family: Arial, 'DejaVu Sans', sans-serif; }
.sr-brand-bahco { background: #e86c3a; color: #ffffff; font-weight: 900; font-size: 12px; padding: 3px 7px; border-radius: 2px; letter-spacing: 0.6px; }
.sr-brand-messer { color: #1b365d; font-weight: 900; font-size: 12px; line-height: 1.05; text-align: left; }
.sr-brand-messer small { display: block; color: #c01f28; font-size: 7px; font-weight: 700; }
.sr-brand-groz { color: #c01f28; font-weight: 900; font-size: 14px; letter-spacing: 0.5px; line-height: 1; }
.sr-brand-groz small { display: block; color: #111111; font-size: 7px; font-weight: 700; text-align: right; }
.sr-brand-castrol { display: inline-flex; align-items: center; gap: 4px; color: #c01f28; font-weight: 900; font-size: 18px; font-style: italic; letter-spacing: -0.3px; }
.sr-brand-castrol i { display: inline-block; width: 17px; height: 17px; border-radius: 999px; background: #00843d; border: 2px solid #c01f28; }
.sr-brand-taegu { color: #005596; font-weight: 900; font-size: 13px; letter-spacing: -0.2px; }
.sr-brand-ewac { color: #5b1d24; font-weight: 900; font-size: 14px; font-style: italic; line-height: 1; }
.sr-brand-ewac small { display: block; color: #333333; font-size: 6.5px; font-style: normal; font-weight: 700; text-align: right; }
.sr-brand-itw { color: #c01f28; font-weight: 900; font-size: 19px; font-style: italic; letter-spacing: 1px; }
.sr-contact-line { text-align: center; font-family: 'Times New Roman', Georgia, serif; font-size: 12.5px; color: #111111; padding: 2px 10mm 0 10mm; }
`;

const LAYOUT = `
<div class="sr-page">
  <header class="sr-header">
    <h1 class="sr-company-name">S R ENGINEERS</h1>
    <p class="sr-address">{{#if companyAddressLine}}{{companyAddressLine}}{{else}}Plot No. 29, IInd Floor, Phase II, Paigha Colony, S.P. Road, Secunderabad, Telangana, India. 500003{{/if}}</p>
    <div class="sr-stripe"></div>
  </header>

  <div class="sr-body">
    <p class="sr-meta-line"><span class="sr-label-ul">Ref:</span> {{quotation.number}}</p>
    <p class="sr-meta-line"><span class="sr-label-ul">Date:</span> {{dateDmy}}</p>

    <div class="sr-to">
      <p>To,</p>
      <p style="margin-top:8px;">M/s. {{customer.companyName}}</p>
      {{#each customer.addressLines}}<p>{{this}}</p>{{/each}}
      {{#if customer.gstin}}<p style="font-weight:400; font-size:12px;">GSTIN: {{customer.gstin}}</p>{{/if}}
    </div>

    {{#if contact.name}}
    <p class="sr-attn">Kind Attn: {{contact.name}}{{#if contact.designation}}, {{contact.designation}}{{/if}}</p>
    {{/if}}

    <div class="sr-subref">
      <p><span class="sr-label-ul">Sub:</span> {{quotation.subject}}</p>
      {{#if quotation.reference}}<p><span class="sr-label-ul">Ref:</span> {{quotation.reference}}</p>{{/if}}
    </div>

    <p class="sr-salutation">{{#if fixed.salutation}}{{fixed.salutation}}{{else}}Dear Sir,{{/if}}</p>
    <p class="sr-intro">{{#if fixed.introduction}}{{nl2br fixed.introduction}}{{else}}We thank you for your enquiry, we are giving our prices for the supply of the same below for your kind perusal with an alternate option as discussed:{{/if}}</p>

    <div class="sr-table-wrap">
      <div class="sr-bg-watermark" aria-hidden="true">
        <div class="wm-main">S R GROUP</div>
        <div class="wm-sub">Over 5 Decades of Trust, Committed to the Future...</div>
      </div>

      <table class="sr-items">
        <thead>
          <tr>
            <th style="width:7%">S.No.</th>
            <th style="width:27%">Your Enquiry</th>
            <th style="width:21%">Our<br/>Recommendation</th>
            <th style="width:10%">HSN<br/>Code</th>
            <th style="width:11%">Pack<br/>Size/MOQ</th>
            <th style="width:10%">Indent<br/>Qty</th>
            <th style="width:14%">Unit Price per<br/>Ltr/Kg</th>
          </tr>
        </thead>
        <tbody>
          {{#each items}}
          <tr>
            <td>{{lineNo}}</td>
            <td>{{#if ../quotation.customerInquiry}}{{nl2br ../quotation.customerInquiry}}{{else}}{{nl2br description}}{{/if}}</td>
            <td>{{productName}}</td>
            <td>{{productCode}}</td>
            <td>{{qty packageSize}} {{uomLabel}}</td>
            <td>{{qty quantity}} {{uomLabel}}</td>
            <td class="price-cell">₹ {{money unitPrice}}</td>
          </tr>
          {{/each}}
        </tbody>
      </table>

      <div class="sr-tc-head">Terms &amp; Conditions</div>
      <table class="sr-tc">
        <tr>
          <td>GST</td>
          <td>{{gstTerms}}</td>
        </tr>
        <tr>
          <td>Delivery</td>
          <td>{{#if quotation.deliveryTerms}}{{nl2br quotation.deliveryTerms}}{{else}}Ex-stock{{/if}}</td>
        </tr>
        <tr>
          <td>Freight</td>
          <td>{{#if freightSummary}}{{freightSummary}}{{else}}FOC for 5 Barrels or more{{/if}}</td>
        </tr>
        <tr>
          <td>Payment Terms</td>
          <td>{{#if quotation.paymentTerms}}{{nl2br quotation.paymentTerms}}{{else}}100% against Proforma Invoice{{/if}}</td>
        </tr>
        <tr>
          <td>Price Validity</td>
          <td>{{#if quotation.validUntil}}Upto {{validUntilLong}}{{else if quotation.priceValidityDays}}{{quotation.priceValidityDays}} days from quotation date{{else}}30 days from quotation date{{/if}}</td>
        </tr>
      </table>
    </div>

    {{#if quotation.additionalNotes}}
    <div class="sr-notes"><strong>Note:</strong> {{nl2br quotation.additionalNotes}}</div>
    {{/if}}

    <div class="sr-closing">
      {{#if fixed.closing}}
        <p>{{nl2br fixed.closing}}</p>
      {{else}}
        <p>We appreciate your patronage and promise to consistently deliver high-quality services.</p>
        <p>We eagerly await your valued order.</p>
      {{/if}}
    </div>

    <div class="sr-sign">
      <p class="for-co">For S R Engineers,</p>
      <p>{{sender.name}}</p>
      {{#if sender.phone}}<p>{{sender.phone}}</p>{{else if sender.email}}<p>{{sender.email}}</p>{{/if}}
    </div>
  </div>

  <footer class="sr-footer">
    <div class="sr-footer-stripe"></div>
    <div class="sr-brands" aria-hidden="true">
      <span class="sr-brand-bahco">BAHCO</span>
      <span class="sr-brand-messer">MESSER<small>Cutting Systems</small></span>
      <span class="sr-brand-groz">GROZ<small>Tools to Trust</small></span>
      <span class="sr-brand-castrol"><i></i>Castrol</span>
      <span class="sr-brand-taegu">TaeguTec</span>
      <span class="sr-brand-ewac">ewac<small>Welding Alloys</small></span>
      <span class="sr-brand-itw">ITW</span>
    </div>
    <div class="sr-contact-line">
      {{#if fixed.footer}}{{fixed.footer}}{{else}}engineers@srgroup.in | Tel: (040) 2790 6209, 2790 6407, 2790 5312 | www.srgroup.in{{/if}}
    </div>
  </footer>
</div>
`;

const srFixedContent = () => ({
  salutation: 'Dear Sir,',
  introduction: 'We thank you for your enquiry, we are giving our prices for the supply of the same below for your kind perusal with an alternate option as discussed:',
  terms: '',
  closing: 'We appreciate your patronage and promise to consistently deliver high-quality services.\n\nWe eagerly await your valued order.',
  footer: 'engineers@srgroup.in | Tel: (040) 2790 6209, 2790 6407, 2790 5312 | www.srgroup.in',
});

export const DEFAULT_TEMPLATES = [
  {
    code: 'CASTROL',
    name: 'Castrol',
    description: 'S R ENGINEERS official Castrol quotation format.',
    layoutHtml: LAYOUT,
    styles: STYLES,
    fixedContent: srFixedContent(),
  },
  {
    code: 'TEGUTEC',
    name: 'Tegutec',
    description: 'S R ENGINEERS official Tegutec quotation format.',
    layoutHtml: LAYOUT,
    styles: STYLES,
    fixedContent: srFixedContent(),
  },
];

export const FIXED_BLOCKS = ['salutation', 'introduction', 'terms', 'closing', 'footer'] as const;
