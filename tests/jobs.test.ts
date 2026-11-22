import { describe, expect, mock, test } from 'bun:test';
import { Result } from 'effect';
import { EVENT_RETENTION_MS } from '~/shared/analytics';
import { SqlClient } from 'effect/sql';
import { Effect } from 'effect';
import { Analytics } from '~/server/analytics.server';
import { scheduledJobs } from '~/server/jobs.server';
import { Messages } from '~/server/messages.server';
import { countRows, testApp } from './support/database';

describe('scheduled job', () => {
  test('retries notifications and deletes expired events in one run', async () => {
    const send = mock(async () => ({ messageId: 'm1' }));
    const app = testApp({ binding: { send } });
    const id = crypto.randomUUID();
    await app.run(
      Effect.gen(function* () {
        const messages = yield* Messages;
        const analytics = yield* Analytics;
        yield* messages.save({
          id,
          name: 'Camille',
          company: 'Exemple',
          email: 'camille@example.com',
          phone: '+33612345678',
          message: 'Nous souhaitons simplifier notre planning.',
          variant: null,
          visitId: null,
        });
        yield* analytics.recordServerEvent({
          visitId: crypto.randomUUID(),
          visitorId: null,
          variant: 'video',
          type: 'form_error',
        });
        const sql = yield* SqlClient.SqlClient;
        yield* sql`UPDATE events SET created_at = ${Date.now() - EVENT_RETENTION_MS - 1000}`;
      }),
    );
    const results = await app.run(scheduledJobs);
    expect(results.every(Result.isSuccess)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await app.run(countRows('events'))).toBe(0);
    expect(await app.run(countRows('contact_messages'))).toBe(1);
  });
});
