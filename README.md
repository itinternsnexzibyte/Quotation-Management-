# Quotation Generation & Management — NexziByte Solutions

A web application to create, price, issue, store and retrieve customer quotations, with server-enforced pricing, configurable quotation numbering, versioned templates, immutable issued snapshots and a full audit trail.

> **Status:** feature-complete against the development document. Templates, pricing rules and the numbering format are **provisional** until the client supplies the inputs listed in [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md). Until then, every generated document is visibly watermarked *provisional*.

## Architecture

| Layer | Location | Technology |
| --- | --- | --- |
| Web frontend | `apps/quotation-web` | Next.js 15 (App Router), React 19, Tailwind CSS v4, TanStack Query, Recharts, Framer Motion, Lucide |
| REST API | `apps/quotation-api` | Node.js, Express 5, zod validation, OpenAPI at `/docs`, Prisma 6 |
| Database | `apps/quotation-api/prisma` | PostgreSQL 17, money as `DECIMAL`, forward-only migrations, integrity triggers |
| PDF engine | `@nexzi/server-core` | Server-side HTML → PDF with headless Chromium (puppeteer-core), versioned Handlebars templates |
| Shared | `packages/server-core`, `packages/ui` | Auth/sessions, RBAC registry, audit, security middleware; UI shell and components |

The web app proxies `/api/*` to the API, so the session cookie is first-party (`HttpOnly`, `SameSite=Strict`, `__Host-` prefixed in production).

### Key rules implemented

- **All calculations run on the server.** The browser shows a live preview returned by `POST /quotations/preview`; submitted totals are ignored.
- **Price protection.** A Quotation User cannot set a price or discount: any value different from the approved price is rejected with `403 PRICE_OVERRIDE_FORBIDDEN` and audited. Administrators may override only within the rule's maximum discount.
- **Pricing is rule-driven and versioned.** Price versions have effective dates and are immutable (DB trigger). Calculation rules (discount, GST inclusive/exclusive, freight, rounding) are configurable per template/product and must be marked client-approved.
- **Numbering** is configurable (`{ENG}{CMP}{YY}{MM}{DD}{SEQ}` by default, reset rule, revision suffix) and allocated inside a transaction on a locked sequence row — concurrent issues never collide. A number is assigned only when a quotation is issued.
- **Immutable history.** Issuing freezes a JSON snapshot, the template version and a stored PDF (with SHA-256). Triggers block changes to issued quotations, their lines, published template versions and price versions. Revisions create a new quotation (`-R1`, `-R2`, …) and mark the original *superseded*.
- **RBAC on every request.** Roles: Administrator and Quotation User (Viewer is available behind `VIEWER_ROLE_ENABLED`, off until confirmed). Quotation Users see only their own quotations by default.
- **Security.** bcrypt password hashing, idle and absolute session timeouts, account lockout, CSRF origin checks, rate limits, Helmet headers, no pricing in logs or URLs, append-only audit log.

## Getting started (development)

Requirements: Node.js 20.11+ (22 recommended), and Google Chrome or Microsoft Edge installed locally for PDF rendering (or set `PDF_BROWSER_PATH`).

```powershell
npm install
Copy-Item apps/quotation-api/.env.example apps/quotation-api/.env
npm run db:start          # embedded PostgreSQL on port 5434 (keep running), or: docker compose up -d postgres
npm run db:migrate
npm run db:seed           # roles, provisional templates, development users, DEMO masters
npm run dev:api           # http://localhost:4101  (OpenAPI: /docs)
npm run dev:web           # http://localhost:3101
```

Development sign-in accounts come from `SEED_*` variables in `apps/quotation-api/.env` (development only; the seed refuses to run when `NODE_ENV=production`). Set an **engineer code** on each user (User management) before they issue quotations — it is part of the quotation number.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript checks for every workspace |
| `npm run lint` | ESLint |
| `npm test` | server-core tests + API unit and integration tests (needs `TEST_DATABASE_URL`; the test database is wiped) |
| `npm run build` | Production build of the API (esbuild) and the web app (Next.js) |
| `npm run backup:db` | `pg_dump` backup to `./backups` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)) |

## Tests

`apps/quotation-api/test` covers the critical scenarios from the testing plan: server-side totals, price/discount tampering by a Quotation User (rejected and audited), admin override limits, MOQ validation, concurrent issue numbering (no duplicates), double-issue protection, snapshot integrity after price/template changes, identical PDF re-downloads, PDF-failure recovery, idempotent create, issued-record immutability (API and database), revisions, admin-only cancellation, RBAC and data isolation, session expiry, CSRF origin checks, customer/product validation and reports.

Calculation validation against the client's real sample quotations is **not possible yet** — samples have not been supplied (open question 4).

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — environment, migrations, first administrator, backups, smoke test, rollback
- [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md) — client inputs and decisions still pending
