/**
 * `bun run db:generate [-- --name add_something]`: diffs the Drizzle schema with Drizzle Kit, then
 * copies any new migration to migrations/ for Wrangler. Arguments go to `drizzle-kit generate`.
 */
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
for (const command of [
  ['bunx', 'drizzle-kit', 'generate', ...Bun.argv.slice(2)],
  ['bun', join(import.meta.dir, 'export-migrations.ts')],
]) {
  const { exitCode } = Bun.spawnSync(command, {
    cwd: root,
    stdio: ['inherit', 'inherit', 'inherit'],
  });
  if (exitCode !== 0) process.exit(exitCode);
}
