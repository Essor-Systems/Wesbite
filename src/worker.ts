import { Effect } from 'effect';
import { submitContact } from './server/contact.server';
import { isAllowedOrigin, readLimitedText } from './server/http.server';
import { ResendMailer } from './server/resend.server';
import { CONTACT_FAILURE_MESSAGES, type ContactApiResponse } from './shared/contact';

const MAX_BODY_BYTES = 24_000;

function jsonResponse(
  body: ContactApiResponse | { readonly ok: false; readonly message: string },
  status: number,
  extraHeaders?: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function handleContact(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, message: 'Method Not Allowed' }, 405, { Allow: 'POST' });
  }

  if (!isAllowedOrigin(request)) {
    return jsonResponse(
      { ok: false, reason: 'invalid', message: CONTACT_FAILURE_MESSAGES.invalid },
      403,
    );
  }

  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return jsonResponse(
      { ok: false, reason: 'invalid', message: CONTACT_FAILURE_MESSAGES.invalid },
      400,
    );
  }

  const rawText = await readLimitedText(request, MAX_BODY_BYTES).catch(() => null);
  if (rawText === null) {
    return jsonResponse(
      { ok: false, reason: 'invalid', message: CONTACT_FAILURE_MESSAGES.invalid },
      400,
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return jsonResponse(
      { ok: false, reason: 'invalid', message: CONTACT_FAILURE_MESSAGES.invalid },
      400,
    );
  }

  const result = await Effect.runPromise(
    submitContact(parsedBody).pipe(
      Effect.provide(
        ResendMailer.layer({
          apiKey: env.RESEND_API_KEY,
          from: env.CONTACT_FROM_EMAIL,
        }),
      ),
    ),
  );

  return jsonResponse(result.body, result.status);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/reconciliation${url.search}`,
        },
      });
    }

    if (url.pathname === '/api/contact') {
      return handleContact(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ ok: false, message: 'Not Found' }, 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
