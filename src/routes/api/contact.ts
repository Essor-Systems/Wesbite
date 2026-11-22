import { createFileRoute } from '@tanstack/solid-router';
import { readContactPost } from '~/shared/contact';
import { submitContact } from '~/server/contact.server';
import { readLimitedText } from '~/server/http.server';
import { runServer } from '~/server/runtime.server';
import { visitorContext } from '~/server/visit.server';

const MAX_BODY_BYTES = 24_000;

/**
 * The contact form without JavaScript: the form posts here, and the visitor lands back on the
 * page with the outcome in the address. With JavaScript, the page calls the same code through a
 * server function instead.
 */
export const Route = createFileRoute('/api/contact')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readLimitedText(request, MAX_BODY_BYTES).catch(() => null);
        const state =
          body === null
            ? ({ kind: 'error', status: 400 } as const)
            : await runServer(
                submitContact({
                  post: readContactPost(new URLSearchParams(body)),
                  ...visitorContext(),
                }),
              );
        const outcome =
          state.kind === 'success' ? 'sent' : state.status === 503 ? 'unavailable' : 'invalid';
        return new Response(null, {
          status: 303,
          headers: { Location: `/?contact=${outcome}#contact` },
        });
      },
    },
  },
});
