import { Effect, Result } from 'effect';
import { Analytics } from './analytics.server';
import type { DatabaseError } from './db.server';
import { Messages } from './messages.server';

/**
 * The scheduled job (every 15 minutes): retries contact notifications that failed, then deletes
 * messages and events past their retention period. Every task runs even if another fails.
 */
export const scheduledJobs = Effect.gen(function* () {
  const messages = yield* Messages;
  const analytics = yield* Analytics;
  const results: ReadonlyArray<Result.Result<unknown, DatabaseError>> = yield* Effect.all(
    [messages.notifyPending(), messages.purgeExpired, analytics.purgeExpired],
    { mode: 'result' },
  );
  for (const result of results) {
    if (Result.isFailure(result)) yield* Effect.logError('Scheduled job failed', result.failure);
  }
  return results;
}).pipe(Effect.withSpan('scheduledJobs'));
