import { SqliteClient } from '@effect/sql-sqlite-bun';
import { SqlClient } from 'effect/sql';
import * as SQLiteBunDrizzle from 'drizzle-orm/effect-sqlite-bun';
import { Effect, Layer, Logger, ManagedRuntime } from 'effect';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AdminSession, trustAdmin } from '~/server/access.server';
import { Analytics } from '~/server/analytics.server';
import { Background } from '~/server/background.server';
import { Database } from '~/server/db.server';
import { Erasures } from '~/server/erasure.server';
import { Mailer, type EmailBinding } from '~/server/mailer.server';
import { Messages } from '~/server/messages.server';

const migrationsDir = join(import.meta.dir, '../../migrations');

/** Applies the D1 migrations to SQLite, so tests run against the production schema. */
const migrate = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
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

/** The Drizzle database over in-memory SQLite, with the same query API as D1. */
const TestDatabase = Layer.effect(
  Database,
  // The two Effect drivers differ only in the shape of raw run results, which no service reads.
  SQLiteBunDrizzle.makeWithDefaults({}) as unknown as Effect.Effect<
    Database['Service'],
    never,
    SqliteClient.SqliteClient
  >,
).pipe(
  Layer.provideMerge(Layer.effectDiscard(migrate)),
  Layer.provideMerge(SqliteClient.layer({ filename: ':memory:' })),
);

export interface TestOptions {
  /** The fake email binding. Without one, notifications are off. */
  binding?: EmailBinding | undefined;
  sender?: string | undefined;
}

/** The admin that test programs run as. */
export const TEST_ADMIN = trustAdmin({ email: 'team@essorsystems.com', source: 'access' });

/** A fresh in-memory app: every service, a fake mailer, and background work that is collected. */
export function testApp({ binding, sender = 'site@example.com' }: TestOptions = {}) {
  const background: Promise<unknown>[] = [];
  const layer = Layer.mergeAll(Analytics.layer, Messages.layer, Erasures.layer).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Mailer.layer(binding, sender),
        Background.layer((promise) => background.push(promise)),
      ),
    ),
    Layer.provideMerge(TestDatabase),
    // Failure paths are tested on purpose; their error logs would only add noise.
    Layer.provideMerge(Logger.layer([])),
  );
  const runtime = ManagedRuntime.make(layer);
  return {
    /** Runs a program as `TEST_ADMIN`, so admin-only operations can be tested too. */
    run: <A, E>(program: Effect.Effect<A, E, Layer.Success<typeof layer> | AdminSession>) =>
      runtime.runPromise(Effect.provideService(program, AdminSession, TEST_ADMIN)),
    /** Waits for work handed to `Background`, as `waitUntil` would after a response. */
    settle: async () => {
      await Promise.all(background.splice(0));
    },
    dispose: () => runtime.dispose(),
  };
}

/** Counts the rows of a table, bypassing the services. */
export const countRows = (table: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const [row] = yield* sql.unsafe<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
    return row?.count ?? 0;
  });
