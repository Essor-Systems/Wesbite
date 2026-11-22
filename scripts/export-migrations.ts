/**
 * Copies migrations written by Drizzle Kit (`drizzle/<timestamp>_<name>/migration.sql`) to the flat,
 * numbered files Wrangler applies (`migrations/NNNN_<name>.sql`). The baseline is skipped because
 * the first three migrations were written by hand before Drizzle Kit was introduced.
 * Running it twice exports nothing new.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const drizzleDir = join(root, 'drizzle');
const migrationsDir = join(root, 'migrations');

const exported = readdirSync(migrationsDir).filter((file) => /^\d{4}_.+\.sql$/.test(file));
let next = Math.max(0, ...exported.map((file) => Number(file.slice(0, 4)))) + 1;

for (const folder of readdirSync(drizzleDir).sort()) {
  const match = /^\d{14}_(.+)$/.exec(folder);
  const source = join(drizzleDir, folder, 'migration.sql');
  if (!match || match[1] === 'baseline' || !existsSync(source)) continue;
  const name = match[1]!;
  if (exported.some((file) => file.slice(5, -4) === name)) continue;
  const target = `${String(next).padStart(4, '0')}_${name}.sql`;
  const sql = readFileSync(source, 'utf8').replaceAll('--> statement-breakpoint', '').trim();
  writeFileSync(join(migrationsDir, target), `${sql}\n`);
  console.log(`Exported ${target}`);
  next += 1;
}
