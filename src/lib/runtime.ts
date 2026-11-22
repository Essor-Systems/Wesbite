import { D1Client } from '@effect/sql-d1';
import { env } from 'cloudflare:workers';
import { ManagedRuntime, type Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import type { NotifyConfig } from './messages';

// One client per isolate, so prepared statements are reused across requests.
const runtime = ManagedRuntime.make(D1Client.layer({ db: env.DB }));

/** Runs a database program against the D1 binding. */
export function runDb<A, E>(program: Effect.Effect<A, E, SqlClient>): Promise<A> {
  return runtime.runPromise(program);
}

/**
 * The Cloudflare email binding and sender address used to notify the team of new messages.
 * Without both, messages are still stored and listed in /admin/messages.
 */
export function notifyConfig(): NotifyConfig {
  return { mailer: env.CONTACT_EMAIL, from: env.CONTACT_FROM_EMAIL || undefined };
}
