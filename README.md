<div align="center">

<img src="docs/assets/banner.svg" alt="NexziByte — Quotation Generation & Management" width="100%"/>

<br/>

<p>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white"/>
  <img alt="React" src="https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white"/>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white"/>
  <img alt="Express" src="https://img.shields.io/badge/Express-5-1e1b4b?style=for-the-badge&logo=express&logoColor=white"/>
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white"/>
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white"/>
</p>
<p>
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white"/>
  <img alt="Puppeteer" src="https://img.shields.io/badge/PDF-Headless_Chromium-40B5A4?style=flat-square&logo=puppeteer&logoColor=white"/>
  <img alt="Vitest" src="https://img.shields.io/badge/tests-54_passing-22c55e?style=flat-square&logo=vitest&logoColor=white"/>
  <img alt="Docker" src="https://img.shields.io/badge/Docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white"/>
  <img alt="OpenAPI" src="https://img.shields.io/badge/OpenAPI-%2Fdocs-6BA539?style=flat-square&logo=openapiinitiative&logoColor=white"/>
  <img alt="Status" src="https://img.shields.io/badge/status-awaiting_client_inputs-f59e0b?style=flat-square"/>
</p>

**Create, price, issue, store and retrieve customer quotations, with pricing that cannot be tampered with, numbering that never collides and history that never changes.**

[✨ Highlights](#-highlights) ·
[🎬 Demo](#-demo) ·
[🖼️ Screenshots](#️-screenshots) ·
[🏗️ Architecture](#️-architecture) ·
[🚀 Quick start](#-quick-start) ·
[🧪 Testing](#-testing) ·
[📦 Deployment](#-deployment) ·
[❓ Open questions](#-open-questions)

</div>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 📌 Overview

**Quotation Generation & Management** is the internal web platform of **NexziByte Solutions Pvt Ltd** for producing customer quotations in the approved **Castrol** and **Tegutec** formats.

The salesperson picks a customer and products. The **server** applies the approved price list and calculation rules, assigns a quotation number and renders the PDF in the exact template. Every issued quotation is frozen as an immutable snapshot, so it can be re-downloaded byte-for-byte, revised or audited years later.

The interface uses the **Atelier Bordeaux** design system: deep royal burgundy and velvet wine with brushed champagne-gold accents on warm alabaster, Playfair Display headings, a top command bar with section ribbons, and subtle motion that respects *reduced motion* settings.

> [!IMPORTANT]
> **Nothing is invented.** Templates, pricing rules and the numbering format are **configurable and provisional** until the client supplies the originals (see [Open questions](#-open-questions)). Until then, every generated document carries a clearly visible *provisional* watermark.

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## ✨ Highlights

<table>
<tr>
<td width="33%" valign="top">

### 🔒 Tamper-proof pricing
All calculations run on the server, on both preview and save; submitted totals are ignored. A Quotation User who sends a price or discount different from the approved one gets `403 PRICE_OVERRIDE_FORBIDDEN`, and the attempt is audited.

</td>
<td width="33%" valign="top">

### 🔢 Collision-free numbering
Quotation numbers are allocated inside a database transaction by an atomic upsert that **locks the sequence row**. Six users issuing at the same moment get six unique numbers. Numbers are assigned only at issue and never reused.

</td>
<td width="33%" valign="top">

### 🧊 Immutable history
Issuing stores a JSON snapshot, the template version and the PDF with its **SHA-256**. PostgreSQL triggers block any change to issued quotations, their lines, published templates and price versions.

</td>
</tr>
<tr>
<td valign="top">

### 📄 Pixel-faithful PDFs
Versioned Handlebars templates (fixed blocks, placeholders, repeating rows, optional sections) are rendered to PDF by headless Chromium. Each quotation always renders with the template version it was issued with.

</td>
<td valign="top">

### 🧮 Rule-driven engine
Discounts, GST (inclusive or exclusive), freight and rounding are **data, not code**. Rules apply globally, per template or per product. Money uses `DECIMAL` end-to-end and never floating point.

</td>
<td valign="top">

### 🛡️ Security by default
bcrypt hashing, idle and absolute session timeouts, account lockout, CSRF origin checks, rate limits and Helmet headers. RBAC runs on **every** API route, the audit log is append-only, and pricing never appears in logs or URLs.

</td>
</tr>
</table>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🎬 Demo

<div align="center">
  <img src="docs/assets/demo.gif" alt="Animated tour: sign in, dashboard, create quotation, server pricing, preview, issue, history, reports, search" width="100%"/>
  <br/><sub>Sign-in → dashboard → create → server-side pricing → template preview → issue → history → reports → global search</sub>
</div>

<br/>

<div align="center">
  <img src="docs/assets/workflow.svg" alt="End-to-end quotation workflow" width="100%"/>
</div>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🧭 Feature tour

<details open>
<summary><b>📊 Dashboard — live figures from real data only</b></summary>
<br/>

- Cards for total quotations, this month, drafts, issued, expiring soon and current issued value
- Monthly trend, status distribution, top customers by issued value, top products by quoted value
- Recent activity and quick actions; a banner warns while the numbering format is unconfirmed
- Global search (<kbd>Ctrl</kbd> + <kbd>K</kbd>) across quotations, customers and products

</details>

<details>
<summary><b>📝 Create quotation — locked pricing, live server preview</b></summary>
<br/>

- Customer → contact person (*Kind Attention*) → template → date; the quotation number stays **locked** until issue
- Product lines pull the approved description, package size, UOM, MOQ and price from the masters
- Quantity is validated against the **MOQ**, and totals are recalculated by the server as you type (debounced)
- Prices are editable only by authorised roles, within the rule's maximum discount
- Delivery terms, payment terms and validity are editable only with the `quotations.edit_terms` permission
- **Cancel · Preview · Save draft · Generate quotation**, with duplicate-submit protection (idempotent `clientRequestId`) and an unsaved-changes guard
- Quotation creation is blocked on phones; tablets and desktops are supported

</details>

<details>
<summary><b>📚 Quotation history — searchable register</b></summary>
<br/>

- Search by number, customer, subject or product; filter by customer, template, status, product and date range
- Sort, paginate, view, download, print and **revise** (`-R1`, `-R2`, … with the original marked *Superseded*)
- Admin-only cancellation with a mandatory reason
- Export to **Excel, CSV or PDF**

</details>

<details>
<summary><b>👥 Masters — customers, products, versioned prices</b></summary>
<br/>

- **Customers**: auto-generated IDs (`CUS00001`), GSTIN validation, duplicate detection, multiple contacts, default terms, quotation statistics
- **Products** (admin-only edits): description, package size, UOM, MOQ, active/inactive
- **Price versions** with effective dates: new prices never alter issued quotations, and history is kept forever

</details>

<details>
<summary><b>💰 Pricing management — admin-only, audited</b></summary>
<br/>

- Current approved price list with version, schedule and applicable rule
- Calculation rules: base, discount type and maximum, GST rate and mode, freight, rounding and effective dates
- **Simulate** a rule before approving it; **Approve** records client confirmation and removes the provisional mark

</details>

<details>
<summary><b>🎨 Templates — versioned formats</b></summary>
<br/>

- Fixed wording blocks, Handlebars layout, CSS, logo upload and version notes
- Preview as HTML or a sample PDF; **publish** a new version and **record client approval**
- Published and retired versions are read-only, enforced by the database

</details>

<details>
<summary><b>📈 Reports</b></summary>
<br/>

- Quotation register (date-wise), customer-wise summary and an optional product-wise summary (off until the client requests it)
- Built from issued snapshots, so reports always match the documents sent; export to Excel, CSV or PDF

</details>

<details>
<summary><b>⚙️ Administration</b></summary>
<br/>

- **Users**: roles, engineer code (used in quotation numbers), designation, phone, reset password, unlock
- **Roles & permissions**: apply the client's confirmed permission matrix
- **Audit log**: append-only record of sign-ins and every sensitive change
- **Settings**: company header, numbering pattern with live preview, defaults, optional reports

</details>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🖼️ Screenshots

> Captured from the running application with clearly labelled **DEMO** data. These are not client data.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/02-dashboard.png" alt="Dashboard"/><p align="center"><b>Dashboard</b></p></td>
<td width="50%"><img src="docs/screenshots/04-create-quotation.png" alt="Create quotation"/><p align="center"><b>Create quotation</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/05-create-quotation-lines.png" alt="Server-calculated lines"/><p align="center"><b>Server-calculated lines & summary</b></p></td>
<td><img src="docs/screenshots/06-preview.png" alt="Template preview"/><p align="center"><b>Template preview (provisional watermark)</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/07-quotation-detail.png" alt="Issued quotation"/><p align="center"><b>Issued quotation · stored PDF · SHA-256</b></p></td>
<td><img src="docs/screenshots/09-history.png" alt="Quotation history"/><p align="center"><b>Quotation history</b></p></td>
</tr>
</table>

<details>
<summary><b>📸 More screenshots (16)</b></summary>
<br/>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/01-login.png" alt="Sign in"/><p align="center"><b>Sign in</b></p></td>
<td width="50%"><img src="docs/screenshots/03-quotations.png" alt="Quotations"/><p align="center"><b>Working quotations</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/08-revision-history.png" alt="Revision history"/><p align="center"><b>Revision history</b></p></td>
<td><img src="docs/screenshots/22-global-search.png" alt="Global search"/><p align="center"><b>Global search (Ctrl + K)</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/10-customers.png" alt="Customers"/><p align="center"><b>Customers</b></p></td>
<td><img src="docs/screenshots/11-customer-detail.png" alt="Customer detail"/><p align="center"><b>Customer detail & history</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/12-products.png" alt="Products"/><p align="center"><b>Products</b></p></td>
<td><img src="docs/screenshots/13-pricing.png" alt="Price list"/><p align="center"><b>Approved price list</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/14-pricing-rules.png" alt="Calculation rules"/><p align="center"><b>Calculation rules</b></p></td>
<td><img src="docs/screenshots/15-templates.png" alt="Templates"/><p align="center"><b>Templates</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/16-template-editor.png" alt="Template editor"/><p align="center"><b>Template versions & editor</b></p></td>
<td><img src="docs/screenshots/17-reports.png" alt="Reports"/><p align="center"><b>Reports & exports</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/18-settings.png" alt="Settings"/><p align="center"><b>Settings & numbering</b></p></td>
<td><img src="docs/screenshots/19-users.png" alt="Users"/><p align="center"><b>User management</b></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/20-roles.png" alt="Roles"/><p align="center"><b>Roles & permissions</b></p></td>
<td><img src="docs/screenshots/21-audit-log.png" alt="Audit log"/><p align="center"><b>Audit log</b></p></td>
</tr>
</table>

</details>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🏗️ Architecture

<div align="center">
  <img src="docs/assets/architecture.svg" alt="System architecture" width="100%"/>
</div>

| Layer | Location | Technology |
| --- | --- | --- |
| 🖥️ Web frontend | `apps/quotation-web` | Next.js 15 (App Router), React 19, Tailwind CSS v4 (Atelier Bordeaux tokens), TanStack Query, Recharts, Framer Motion, Lucide |
| ⚙️ REST API | `apps/quotation-api` | Node.js, Express 5, zod validation, OpenAPI at `/docs`, Prisma 6 |
| 🗄️ Database | `apps/quotation-api/prisma` | PostgreSQL 17, `DECIMAL` money, forward-only migrations, integrity triggers |
| 📄 PDF engine | `packages/server-core` | HTML → PDF with headless Chromium (puppeteer-core), versioned Handlebars templates |
| 🧩 Shared | `packages/server-core`, `packages/ui` | Auth and sessions, RBAC registry, audit, security middleware; UI shell and components |

The web app proxies `/api/*` to the API, so the session cookie is first-party (`HttpOnly`, `SameSite=Strict`, `__Host-` prefixed in production).

### 🔄 Quotation lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Draft: Save draft
    Draft --> Draft: Edit (server recalculates)
    Draft --> [*]: Discard
    Draft --> Issued: Generate (number · snapshot · PDF)
    Issued --> Superseded: Revise (creates -R1, -R2 …)
    Issued --> Cancelled: Admin cancels (reason required)
    Issued --> Expired: Validity period ends
    Superseded --> [*]
    Cancelled --> [*]
```

### ⚡ What happens when you click *Generate quotation*

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant W as Web app
    participant A as API
    participant D as PostgreSQL
    participant P as Chromium PDF
    U->>W: Generate quotation
    W->>A: POST /quotations/:id/issue
    A->>A: RBAC check · re-price every line from approved masters
    A->>D: BEGIN · upsert sequence row (INSERT … ON CONFLICT DO UPDATE, row-locked)
    D-->>A: next sequence value
    A->>D: store number, JSON snapshot, template version · COMMIT
    A->>P: render frozen snapshot with frozen template
    P-->>A: PDF bytes
    A->>A: SHA-256 · save to private storage · audit log
    A-->>W: issued quotation
    W-->>U: number, preview, download & print
```

### 🔢 Quotation numbering

<div align="center">
  <img src="docs/assets/numbering.svg" alt="Quotation number format" width="85%"/>
</div>

The pattern is configurable in **Settings → Quotation numbering** with these tokens: `{ENG}` engineer code, `{CMP}` company code, `{YYYY}` `{YY}` `{MM}` `{DD}` date (IST) and `{SEQ}` sequence. You can also set the sequence digits, the reset rule (daily, monthly, yearly or never) and the revision suffix (`-R{REV}`).

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🛡️ Security & roles

<table>
<tr><th>Control</th><th>Implementation</th></tr>
<tr><td>🔑 Authentication</td><td>bcrypt password hashing · <code>HttpOnly</code> <code>SameSite=Strict</code> session cookie · idle (30 min) and absolute (8 h) timeouts · lockout after repeated failures</td></tr>
<tr><td>🧱 Authorisation</td><td>Permission declared on <b>every</b> route in the API registry; hiding a UI field is never relied on</td></tr>
<tr><td>🧾 Price protection</td><td>Unauthorised price or discount → <code>403</code> + audit entry; admin overrides limited by the rule's maximum discount</td></tr>
<tr><td>🌐 Web hardening</td><td>CSRF origin check · rate limiting · Helmet headers · CSP · <code>X-Frame-Options: DENY</code> · sandboxed document preview</td></tr>
<tr><td>🧊 Data integrity</td><td>PostgreSQL triggers: issued quotations, lines, published templates and price versions are immutable; the audit log is append-only</td></tr>
<tr><td>🙈 Privacy</td><td>No pricing in logs, URLs or error messages; PDFs kept in private storage, never web-served</td></tr>
</table>

| Capability | 👑 Administrator | 🧑‍💼 Quotation User | 👀 Viewer *(if confirmed)* |
| --- | :---: | :---: | :---: |
| Manage users, roles, settings | ✅ | — | — |
| Manage products, prices, rules, templates | ✅ | — | — |
| Manage customers | ✅ | as confirmed | — |
| Create quotations (approved pricing) | ✅ | ✅ | — |
| Change price / discount | ✅ within rule limits | ❌ rejected by server | — |
| View quotations | all | own | read-only |
| Download / print PDF | ✅ | ✅ | read-only |
| Cancel quotations · view audit log | ✅ | — | — |

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🚀 Quick start

> **Requirements:** Node.js 20.11+ (22 recommended) and Google Chrome or Microsoft Edge installed locally for PDF rendering (or set `PDF_BROWSER_PATH`).

```powershell
# 1 · install
npm install
Copy-Item apps/quotation-api/.env.example apps/quotation-api/.env

# 2 · database (embedded PostgreSQL on port 5434 — keep it running)
npm run db:start          # or: docker compose up -d postgres

# 3 · schema + development data
npm run db:migrate
npm run db:seed           # roles, provisional templates, dev users, DEMO masters

# 4 · run
npm run dev:api           # http://localhost:4101   (OpenAPI → /docs)
npm run dev:web           # http://localhost:3101
```

Development sign-in accounts come from the `SEED_*` variables in `apps/quotation-api/.env`. They are for development only, and the seed refuses to run when `NODE_ENV=production`.

> [!TIP]
> Set an **engineer code** on each user (*User management*) before they issue quotations, because it is part of the quotation number.

### 📜 Scripts

| Command | What it does |
| --- | --- |
| `npm run dev:api` / `npm run dev:web` | Start the API (watch mode) and the web app |
| `npm run typecheck` | TypeScript checks for every workspace |
| `npm run lint` | ESLint across the monorepo |
| `npm test` | server-core tests + API unit and integration tests (uses `TEST_DATABASE_URL`, which is wiped) |
| `npm run build` | Production build: API bundle (esbuild) + Next.js |
| `npm run db:migrate` / `npm run db:seed` | Apply migrations / load development data |
| `npm run backup:db` | `pg_dump` backup into `./backups` |

### 🔧 Key environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL`, `TEST_DATABASE_URL` | Application and test databases |
| `ALLOWED_ORIGINS` | Origins allowed to make state-changing requests (CSRF) |
| `COOKIE_SECURE`, `TRUST_PROXY` | Required behind HTTPS in production |
| `SESSION_IDLE_MINUTES`, `SESSION_ABSOLUTE_HOURS` | Session timeouts |
| `LOGIN_MAX_FAILED_ATTEMPTS`, `LOGIN_LOCKOUT_MINUTES` | Account lockout policy |
| `STORAGE_DIR`, `PDF_BROWSER_PATH` | Private PDF storage, Chromium path |
| `VIEWER_ROLE_ENABLED`, `BLOCK_MOBILE_PRICING` | Feature switches pending client confirmation |
| `BOOTSTRAP_ADMIN_*` | First administrator on an empty production database |

The full list with comments is in [`apps/quotation-api/.env.example`](apps/quotation-api/.env.example).

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🗂️ Project structure

```text
quotation-management/
├── apps/
│   ├── quotation-api/              # REST API
│   │   ├── prisma/                 # schema, migrations (incl. integrity triggers), seed
│   │   ├── src/
│   │   │   ├── quotations/         # create · preview · issue · revise · cancel · PDF
│   │   │   ├── pricing/            # pure calculation engine + rule resolution
│   │   │   ├── templates/          # versioned templates, rendering, amount in words
│   │   │   ├── modules/            # customers · products · pricing rules · users · insights
│   │   │   ├── numbering.ts        # locked, configurable sequence allocation
│   │   │   └── settings.ts         # company, numbering, defaults
│   │   └── test/                   # unit + integration suites
│   └── quotation-web/              # Next.js frontend (App Router)
│       └── src/{app,components,lib}
├── packages/
│   ├── server-core/                # auth, RBAC registry, audit, security, money, PDF, storage
│   └── ui/                         # design tokens, app shell, data table, dialogs, admin screens
├── infra/
│   ├── docker/                     # API + web Dockerfiles, entrypoint, env example
│   ├── dev-db/                     # embedded PostgreSQL for local development
│   └── scripts/backup-db.mjs
├── docs/                           # deployment guide, open questions, screenshots, assets
└── docker-compose.yml
```

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🔌 API reference

The full interactive reference is served at **`/docs`** (OpenAPI). The main endpoints:

<details>
<summary><b>Show endpoints</b></summary>
<br/>

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/change-password` |
| Quotations | `GET/POST /quotations` · `GET/PUT /quotations/:id` · `POST /quotations/preview` · `POST /quotations/:id/issue` · `POST /quotations/:id/revise` · `PUT /quotations/:id/status` · `GET /quotations/:id/pdf` · `GET /quotations/:id/preview` · `GET /quotations/:id/history` |
| Customers | `GET/POST /customers` · `GET/PUT /customers/:id` · `/customers/:id/contacts` · `GET /customers/:id/quotations` · `GET /customers/options` |
| Products & prices | `GET/POST /products` · `GET/PUT /products/:id` · `POST /products/:id/prices` · `POST /products/:id/prices/:priceId/retire` · `GET /products/:id/price-history` · `GET /pricing/overview` |
| Pricing rules | `GET/POST /pricing-rules` · `PUT /pricing-rules/:id` · `POST /pricing-rules/:id/simulate` · `POST /pricing-rules/:id/client-approval` |
| Templates | `GET /templates` · `POST /templates/:id/versions` · `…/versions/:versionId/{preview,publish,client-approval,logo}` · `GET /templates/placeholders` |
| Insights | `GET /dashboard` · `GET /reports/register` · `GET /reports/customers` · `GET /reports/products` · `GET /search` · `GET /notifications` |
| Admin | `GET/POST /users` · `PUT /users/:id` · `POST /users/:id/reset-password` · `POST /users/:id/unlock` · `GET /roles` · `PUT /roles/:id/permissions` · `GET /audit-logs` · `GET/PUT /settings` |

</details>

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🧪 Testing

```text
✔ server-core            6 tests
✔ unit                  16 tests   pricing engine · numbering · amount in words
✔ integration           32 tests   quotations · masters · reports · PDF failure recovery
──────────────────────────────────
  54 passing
```

| Scenario from the testing plan | Covered |
| --- | :---: |
| Server-side totals; client-submitted totals ignored | ✅ |
| Quotation User price/discount tampering rejected (`403`) and audited | ✅ |
| Admin override within / beyond the rule limit | ✅ |
| MOQ validation; issuing with no lines rejected | ✅ |
| 6 concurrent issues → unique numbers; double issue uses one number | ✅ |
| Snapshot unchanged after price or template changes; identical PDF re-downloads | ✅ |
| Issued quotation immutable via API **and** directly in the database | ✅ |
| Revisions (`-R1`), supersede, history; admin-only cancel with reason | ✅ |
| RBAC isolation, no price leakage, session expiry, foreign-origin requests blocked | ✅ |
| PDF failure leaves the quotation issued and allows regeneration | ✅ |
| Idempotent create (`clientRequestId`) | ✅ |
| Calculations equal the client's sample quotations | ⏳ samples pending |
| Visual comparison with the Castrol / Tegutec originals | ⏳ originals pending |

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 📦 Deployment

Docker images for the API (with Chromium and fonts) and the web app are included:

```bash
cp infra/docker/quotation-api.env.example infra/docker/quotation-api.env   # fill in, never commit
POSTGRES_PASSWORD=<secret> docker compose --profile app up -d --build
```

The API applies pending migrations at start-up. The full guide is in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. It covers HTTPS, environment, the first administrator, the go-live checklist, smoke tests, daily backups with restore tests, and rollback.

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## ❓ Open questions

These items block finalising pricing, numbering and templates. All of them are configurable in the app once answered:

| # | Pending from the client | Where it is configured |
| :---: | --- | --- |
| 1 | Original Castrol & Tegutec templates (all variations) | Templates → new version → approve |
| 2 | Product list with descriptions, pack sizes, UOM, MOQ | Products |
| 3 | Approved prices; discount, GST, freight, rounding rules | Pricing management |
| 4 | Sample completed quotations | Calculation validation & visual release gate |
| 5 | Numbering convention with real examples | Settings → Quotation numbering |
| 6 | Revision rules and approval process | Settings → Revisions |
| 7 | Users, roles, who may change price or discount | User management · Roles & permissions |
| 8 | Required reports and acceptance criteria | Settings → Optional reports |

The full log is in **[docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md)**.

<img src="docs/assets/divider.svg" width="100%" alt=""/>

## 🗺️ Roadmap

- [x] Masters: customers, products, versioned prices
- [x] Rule-driven pricing engine with server enforcement
- [x] Configurable, concurrency-safe numbering
- [x] Versioned templates and stored PDFs with integrity hashes
- [x] History, revisions, cancellation, reports and exports
- [x] RBAC, audit log, security hardening, Docker and backups
- [ ] Load the client's original templates and record approval
- [ ] Load real products, prices and rules; validate against sample quotations
- [ ] Confirm the numbering format and revision rules
- [ ] UAT with client-nominated users and sign-off

<img src="docs/assets/divider.svg" width="100%" alt=""/>

<div align="center">

**Built for NexziByte Solutions Pvt Ltd**

<sub>Proprietary and confidential. All rights reserved.</sub>

</div>
