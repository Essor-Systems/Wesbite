import { SqliteClient } from '@effect/sql-sqlite-bun';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const migrationsDir = join(import.meta.dir, '../../migrations');

/** Applies the D1 migrations to SQLite so tests run the production SQL. */
const migrate = Effect.gen(function* () {
  const sql = yield* SqlClient;
  for (const file of readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const statements = readFileSync(join(migrationsDir, file), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) yield* sql.unsafe(statement);
  }
});

/** A fresh in-memory database, shared by every program run through the returned runtime. */
export const testDatabase = () =>
  ManagedRuntime.make(
    Layer.effectDiscard(migrate).pipe(
      Layer.provideMerge(SqliteClient.layer({ filename: ':memory:' })),
    ),
  );

export function runWith<A, E>(
  database: ReturnType<typeof testDatabase>,
  program: Effect.Effect<A, E, SqlClient>,
) {
  return database.runPromise(program);
}
