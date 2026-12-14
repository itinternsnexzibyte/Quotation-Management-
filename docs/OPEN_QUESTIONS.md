# Open questions and pending configuration

Nothing below has been invented. Each item is either configurable in the application (so it can be set once the client answers) or clearly marked *provisional* in generated documents.

## Client inputs (development document §15)

| # | Item | Status | Where it is configured |
| --- | --- | --- | --- |
| 1 | Original Castrol and Tegutec templates, all variations | **Pending** — provisional layouts are watermarked | Templates → new version → layout, styles, fixed wording, logo; then *Record client approval* |
| 2 | Product list (~8): descriptions, package sizes, UOM, MOQ | **Pending** — only DEMO products exist in development | Products |
| 3 | Approved price list; discount, GST and freight rules; rounding | **Pending** | Pricing management → Price list / Calculation rules (mark each rule client-approved) |
| 4 | Sample completed quotations per template | **Pending** — needed for calculation validation and the visual comparison release gate | — |
| 5 | Numbering convention with real examples | **Pending** — default `{ENG}{CMP}{YY}{MM}{DD}{SEQ}` shown as unconfirmed | Settings → Quotation numbering (tick *The client has confirmed this format*) |
| 6 | Revision rules, status values, approval process | **Pending** — current behaviour: revision = original number + `-R{n}`, original becomes *Superseded* | Settings → Quotation numbering → Revisions |
| 7 | User list, roles, who may change price/discount | **Pending** | User management; Roles & permissions |
| 8 | Required reports, acceptance criteria, single point of contact | **Pending** — register, customer-wise and date-wise are built; product-wise is off | Settings → Optional reports |
| 9 | Client validation meeting | **Pending** | — |

## Open questions log (development document §16)

| # | Question | Current handling |
| --- | --- | --- |
| 1 | Exact number pattern, padding, daily reset; effect of revisions and cancellations | Configurable pattern, sequence digits and reset (day/month/year/never). Cancelled numbers are never reused. |
| 2 | Do calculations differ between Castrol and Tegutec, or between products? | Rules can be scoped globally, per template or per product; the most specific approved rule applies. |
| 3 | Which fields may a Quotation User edit (delivery, payment terms, validity)? | Controlled by the `quotations.edit_terms` permission (on by default for Quotation Users; remove it in Roles & permissions if not allowed). |
| 4 | Is discount approval needed beyond role restriction? | Not implemented — only role-based restriction and the rule's maximum discount. |
| 5 | How are revisions handled and numbered? | See input 6. |
| 6 | Is a Viewer / Management role required? | Implemented but disabled (`VIEWER_ROLE_ENABLED=false`). |
| 7 | Must past quotations be imported? | No import tool built. |
| 8 | Hosting environment and backup responsibility | Docker images and backup script provided; owner not decided. |

## Other items to confirm

- Company header details (name, address, GSTIN, contact) — Settings → Company.
- Default price validity period — left empty until confirmed.
- Company logo and each template's logo.
- Whether quotation creation must be blocked on phones (currently blocked; tablets allowed — `BLOCK_MOBILE_PRICING`).
- Session timeout policy (currently 30 minutes idle, 8 hours absolute).
