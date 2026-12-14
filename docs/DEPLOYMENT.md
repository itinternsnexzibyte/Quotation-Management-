# Deployment and operations

## 1. Prerequisites

- Hosting approved by the client, served **only over HTTPS** through a reverse proxy (nginx, Caddy, IIS, a cloud load balancer) in front of the web container.
- PostgreSQL 17 (UTF8 encoding).
- Docker (recommended), or Node.js 22 with Chromium/Chrome/Edge and fonts installed for PDF rendering.

## 2. Configuration

Copy `infra/docker/quotation-api.env.example` to `infra/docker/quotation-api.env` (never commit it) and set:

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | Dedicated database user with rights on the `quotation` database only |
| `ALLOWED_ORIGINS` | The public HTTPS origin of the web app |
| `COOKIE_SECURE=true`, `TRUST_PROXY=1` | Required behind HTTPS proxies |
| `STORAGE_DIR` | Persistent, private volume for stored quotation PDFs and logos (not web-served) |
| `BOOTSTRAP_ADMIN_*` | First administrator, created at start-up if missing; must change the password at first sign-in. Remove afterwards. |
| `VIEWER_ROLE_ENABLED`, `BLOCK_MOBILE_PRICING` | See open questions |

The web image is built with `API_INTERNAL_URL` pointing at the API container.

## 3. Install / upgrade

```bash
POSTGRES_PASSWORD=<secret> docker compose --profile app up -d --build
```

The API container applies pending migrations at start-up (`RUN_MIGRATIONS=true`, forward-only `prisma migrate deploy`). Without Docker:

```bash
npm ci
npm run db:migrate
npm run build
npm run start -w @nexzi/quotation-api   # and: npm run start (web)
```

Do **not** run `npm run db:seed` in production (it refuses when `NODE_ENV=production`). Provisional templates and roles are created automatically at API start-up.

### Go-live checklist

1. Sign in as the bootstrap administrator and change the password.
2. Settings → Company details; Quotation numbering (confirm format); defaults.
3. User management → create users, set each user's **engineer code**.
4. Products and approved price list; calculation rules (mark client-approved).
5. Templates → publish the versions reproducing the client originals and record client approval. Compare sample PDFs visually with the originals (release gate).
6. Run the smoke test below.

## 4. Smoke test

1. `GET /api/ready` returns 200.
2. Sign in; the dashboard loads.
3. Create a quotation for a real customer, preview, and generate it: a number is assigned and the PDF downloads.
4. Download the PDF again: the integrity hash on the detail page is unchanged.
5. Sign in as a Quotation User: pricing fields are locked; the quotation history shows only their own quotations.
6. Audit log shows the sign-ins and the quotation events.

## 5. Backups and restore

Back up the database **and** `STORAGE_DIR` daily.

```bash
DATABASE_URL=postgresql://backup_user@db-host:5432/quotation BACKUP_DIR=/var/backups/quotation npm run backup:db
tar -czf /var/backups/quotation/files-$(date +%Y%m%d).tar.gz -C /var/lib/docker/volumes quotation-management_quotation-files
find /var/backups/quotation -type f -mtime +30 -delete
```

Restore test (record date, backup used and result each time):

```bash
createdb restore_check
pg_restore --no-owner --dbname=postgresql://admin@db-host:5432/restore_check quotation-YYYYMMDD-HHMM.dump
psql postgresql://admin@db-host:5432/restore_check -c "select count(*) from quotations;"
```

Copy backups off the server and encrypt them: they contain pricing data.

## 6. Rollback

- **Application:** redeploy the previous image tags (`docker compose up -d` with the earlier build). Migrations are forward-only and additive, so the previous version runs against the upgraded schema unless the release notes say otherwise.
- **Database:** if a release must be reverted together with its data changes, stop the API, restore the pre-release backup, and redeploy the previous version. Take a backup immediately before every upgrade.
