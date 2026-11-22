import { createFileRoute } from '@tanstack/solid-router';
import { getCookie } from '@tanstack/solid-start/server';
import { Effect } from 'effect';
import { decodeEventBatch } from '~/shared/analytics';
import { isUuid, VISITOR_COOKIE } from '~/shared/experiment';
import { Analytics } from '~/server/analytics.server';
import { readLimitedText } from '~/server/http.server';
import { runServer } from '~/server/runtime.server';

const MAX_BODY_BYTES = 16_000;

/** Measurement events from the landing page. The start middleware has checked the origin. */
export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readLimitedText(request, MAX_BODY_BYTES).catch(() => null);
        if (body === null) return new Response(null, { status: 413 });
        const visitor = getCookie(VISITOR_COOKIE);
        const stored = await runServer(
          decodeEventBatch(body).pipe(
            Effect.flatMap((batch) =>
              Analytics.use((analytics) =>
                analytics.recordClientEvents({
                  batch,
                  visitorId: isUuid(visitor) ? visitor : null,
                }),
              ),
            ),
            Effect.as(true),
            Effect.catchTag('SchemaError', () => Effect.succeed(false)),
            // Measurement must never break the page: a database failure is logged, not reported.
            Effect.catch((error) =>
              Effect.logError('Could not store analytics events', error).pipe(Effect.as(true)),
            ),
          ),
        );
        return new Response(null, { status: stored ? 204 : 400 });
      },
    },
  },
});
