import { handle } from '@astrojs/cloudflare/handler';
import { Effect, Result } from 'effect';
import { purgeExpiredEvents } from './lib/analytics';
import { notifyPendingMessages, purgeExpiredMessages } from './lib/messages';
import { notifyConfig, runDb } from './lib/runtime';

/** Every job runs even if another fails. */
export const scheduledJobs = () =>
  Effect.all(
    [notifyPendingMessages(notifyConfig()), purgeExpiredMessages(), purgeExpiredEvents()],
    { mode: 'result' },
  );

/**
 * The Worker entry point: Astro serves every request, and the cron trigger in `wrangler.jsonc`
 * retries team notifications that failed and deletes data past its retention period.
 */
export default {
  fetch: handle,
  scheduled(
    _controller: unknown,
    _env: unknown,
    context: { waitUntil(promise: Promise<unknown>): void },
  ) {
    context.waitUntil(
      runDb(scheduledJobs()).then((results) => {
        for (const result of results as ReadonlyArray<Result.Result<unknown, unknown>>) {
          if (Result.isFailure(result)) console.error('Scheduled job failed', result.failure);
        }
      }),
    );
  },
};
