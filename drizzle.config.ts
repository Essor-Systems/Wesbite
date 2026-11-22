import { defineConfig } from 'drizzle-kit';

// `bun run db:generate` diffs src/server/db/schema.ts against the latest snapshot in drizzle/,
// then scripts/export-migrations.ts copies each new migration to migrations/ as a numbered .sql
// file, because Wrangler applies flat files. Drizzle Kit never connects to the database.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
});
