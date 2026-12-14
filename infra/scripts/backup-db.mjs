// Creates a timestamped PostgreSQL backup (pg_dump custom format) of the quotation database.
// Usage:  npm run backup:db                      (reads DATABASE_URL from the environment or apps/quotation-api/.env)
//         BACKUP_DIR=D:\backups npm run backup:db
// Requires pg_dump (PostgreSQL client tools) on PATH, or PG_DUMP_PATH pointing to it.
// Back up the API's STORAGE_DIR (stored quotation PDFs) alongside the database: see docs/DEPLOYMENT.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(process.cwd(), 'apps/quotation-api/.env');
if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
// pg_dump does not understand Prisma's ?schema= parameter.
const dbUrl = url.replace(/([?&])schema=[^&]*&?/, '$1').replace(/[?&]$/, '');
const dir = resolve(process.env.BACKUP_DIR ?? 'backups');
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
const file = resolve(dir, `quotation-${stamp}.dump`);
const pgDump = process.env.PG_DUMP_PATH ?? 'pg_dump';

const res = spawnSync(pgDump, ['--format=custom', '--no-owner', '--no-privileges', `--file=${file}`, `--dbname=${dbUrl}`], { stdio: 'inherit' });
if (res.error || res.status !== 0) {
  console.error(res.error ? `Could not run ${pgDump}: ${res.error.message}` : `pg_dump exited with code ${res.status}`);
  process.exit(1);
}
console.log(`Backup written: ${file} (${(statSync(file).size / 1024).toFixed(1)} KiB)`);
console.log('Restore test: createdb restore_check && pg_restore --no-owner --dbname=<url>/restore_check ' + file);
