import { env, waitUntil } from 'cloudflare:workers';
import { Layer, ManagedRuntime, type Effect } from 'effect';
import { AdminAccess } from './access.server';
import { Analytics } from './analytics.server';
import { Background } from './background.server';
import { Database } from './db.server';
import { Erasures } from './erasure.server';
import { Mailer } from './mailer.server';
import { Messages } from './messages.server';

/** Cloudflare bindings and settings: the D1 database, Access, and the optional email binding. */
const Infrastructure = Layer.mergeAll(
  Database.layerD1(env.DB),
  Mailer.layer(env.CONTACT_EMAIL, env.CONTACT_FROM_EMAIL || undefined),
  Background.layer(waitUntil),
  AdminAccess.layer({
    teamDomain: env.CF_ACCESS_TEAM_DOMAIN,
    audience: env.CF_ACCESS_AUD,
    memberIdp: env.CF_ACCESS_MEMBER_IDP,
    // `import.meta.env.DEV` is false in production builds, which drop the local bypass entirely.
    localAccess: import.meta.env.DEV && env.ADMIN_LOCAL_ACCESS === 'true',
  }),
);

export const AppLayer = Layer.mergeAll(Analytics.layer, Messages.layer, Erasures.layer).pipe(
  Layer.provideMerge(Infrastructure),
);

// One runtime per isolate, so prepared statements are reused across requests.
const runtime = ManagedRuntime.make(AppLayer);

export type AppServices = Layer.Success<typeof AppLayer>;

/** Runs a program against the Worker's bindings. */
export function runServer<A, E>(program: Effect.Effect<A, E, AppServices>): Promise<A> {
  return runtime.runPromise(program);
}
