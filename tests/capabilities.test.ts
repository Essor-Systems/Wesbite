import { describe, expect, test } from 'bun:test';
import type { Effect } from 'effect';
import { trustAdmin, type AdminSession, type VerifiedAdmin } from '~/server/access.server';
import { Analytics } from '~/server/analytics.server';
import { Erasures } from '~/server/erasure.server';
import { Messages } from '~/server/messages.server';
import { Mailer } from '~/server/mailer.server';

/**
 * These are checks for the compiler, run by `bun run check`: each `@ts-expect-error` fails the
 * type check if the line below it ever compiles.
 */

/** What `runServer` accepts: effects that need nothing beyond the app's own services. */
type Public<A> = Effect.Effect<A, unknown, Messages | Analytics | Erasures | Mailer>;

describe('admin capability', () => {
  test('admin-only operations cannot run without a session', () => {
    const inbox = Messages.use((messages) => messages.list());
    const report = Analytics.use((analytics) => analytics.report({ since: 0 }));
    const history = Erasures.use((erasures) => erasures.history());
    // @ts-expect-error reading the inbox needs an AdminSession
    const publicInbox: Public<unknown> = inbox;
    // @ts-expect-error the A/B results need an AdminSession
    const publicReport: Public<unknown> = report;
    // @ts-expect-error the erasure history needs an AdminSession
    const publicHistory: Public<unknown> = history;
    const withSession: Effect.Effect<unknown, unknown, Messages | AdminSession> = inbox;
    expect([publicInbox, publicReport, publicHistory, withSession]).toHaveLength(4);
  });

  test('public operations need no session', () => {
    const save: Public<unknown> = Messages.use((messages) =>
      messages.save({
        id: 'x',
        name: 'x',
        company: 'x',
        email: 'x',
        phone: 'x',
        message: 'x',
        variant: null,
        visitId: null,
      }),
    );
    expect(save).toBeDefined();
  });

  test('a verified admin cannot be written by hand', () => {
    // @ts-expect-error an identity object is not a verified admin
    const forged: VerifiedAdmin = { email: 'attacker@example.com', source: 'access' };
    const real: VerifiedAdmin = trustAdmin({ email: 'team@essorsystems.com', source: 'access' });
    expect(forged.email).not.toBe(real.email);
  });
});
