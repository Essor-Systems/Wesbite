/**
 * Fails when src/server/db/schema.ts no longer matches the migrations, that is, when
 * `drizzle-kit generate` would write a new migration. Run `bun run db:generate` to fix it.
 */
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const drizzleDir = join(import.meta.dir, '..', 'drizzle');
const before = new Set(readdirSync(drizzleDir));
const run = Bun.spawnSync(['bunx', 'drizzle-kit', 'generate', '--name', 'drift_check'], {
  cwd: join(import.meta.dir, '..'),
});
const created = readdirSync(drizzleDir).filter((folder) => !before.has(folder));
for (const folder of created) rmSync(join(drizzleDir, folder), { recursive: true });

if (run.exitCode !== 0 || created.length > 0) {
  console.error('The Drizzle schema and the migrations differ. Run `bun run db:generate`.');
  process.exit(1);
}
console.log('The Drizzle schema matches the migrations.');
