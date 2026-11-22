import { D1Client } from '@effect/sql-d1';
import { Context, Layer } from 'effect';
import * as SQLiteD1Drizzle from 'drizzle-orm/effect-d1';
import type { EffectDrizzleQueryError } from 'drizzle-orm/effect-core';

/** Every database failure, carrying the query that failed. */
export type DatabaseError = EffectDrizzleQueryError;

/**
 * The Drizzle database. Its queries are Effects: `yield* db.select().from(table)`.
 * Production runs on Cloudflare D1; tests provide an in-memory SQLite database with the same shape.
 */
export class Database extends Context.Service<Database, SQLiteD1Drizzle.EffectSQLiteD1Database>()(
  'essor/Database',
) {
  /** One client per isolate, so prepared statements are reused across requests. */
  static readonly layerD1 = (binding: Parameters<typeof D1Client.layer>[0]['db']) =>
    Layer.effect(Database, SQLiteD1Drizzle.makeWithDefaults({})).pipe(
      Layer.provide(D1Client.layer({ db: binding })),
    );
}
