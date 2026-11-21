import { D1Client } from '@effect/sql-d1';
import { env } from 'cloudflare:workers';
import { getSecret } from 'astro:env/server';
import { ManagedRuntime, type Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

// One client per isolate, so prepared statements are reused across requests.
const runtime = ManagedRuntime.make(D1Client.layer({ db: env.DB }));

/** Runs a database program against the D1 binding. */
export function runDb<A, E>(program: Effect.Effect<A, E, SqlClient>): Promise<A> {
  return runtime.runPromise(program);
}

export function mailConfig() {
  return { apiKey: getSecret('RESEND_API_KEY'), from: getSecret('CONTACT_FROM_EMAIL') };
}
