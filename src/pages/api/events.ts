import type { APIRoute } from 'astro';
import { Effect } from 'effect';
import { decodeEventBatch, recordClientEvents } from '../../lib/analytics';
import { isUuid, VISITOR_COOKIE } from '../../lib/experiment';
import { isAllowedOrigin, readLimitedText } from '../../lib/http';
import { runDb } from '../../lib/runtime';

export const prerender = false;
const MAX_BODY_BYTES = 16_000;

export const POST: APIRoute = async ({ request, cookies, site }) => {
  if (!isAllowedOrigin(request, site?.origin)) return new Response(null, { status: 403 });
  const body = await readLimitedText(request, MAX_BODY_BYTES).catch(() => null);
  if (body === null) return new Response(null, { status: 413 });
  const visitor = cookies.get(VISITOR_COOKIE)?.value;
  const stored = await runDb(
    decodeEventBatch(body).pipe(
      Effect.flatMap((batch) =>
        recordClientEvents({ batch, visitorId: isUuid(visitor) ? visitor : null }),
      ),
      Effect.as(true),
      Effect.catchTag('SchemaError', () => Effect.succeed(false)),
    ),
  ).catch((error: unknown) => {
    console.error('Could not store analytics events', error);
    return true;
  });
  return new Response(null, { status: stored ? 204 : 400 });
};
