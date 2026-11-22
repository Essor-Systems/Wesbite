import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/solid-start';
import { ADMIN_ONLY_METHODS, isAdminPath, SAFE_METHODS } from '~/shared/admin';
import { TRUSTED_ORIGINS } from '~/shared/site';

/**
 * Anything that changes data must come from this site. Browsers send `Sec-Fetch-Site`; the other
 * checks cover older ones. This covers server functions, `/api/contact` and `/api/events`.
 */
const sameOrigin = createCsrfMiddleware({
  filter: ({ request }) => !SAFE_METHODS.has(request.method),
  origin: (origin, { request }) =>
    origin === new URL(request.url).origin || TRUSTED_ORIGINS.includes(origin),
});

/**
 * The dashboard is never cached, indexed or framed. Its pages are read-only documents: every
 * change goes through a server function, which checks the Access token again.
 */
const adminHeaders = createMiddleware().server(async ({ next, request, pathname }) => {
  if (!isAdminPath(pathname)) return next();
  if (!ADMIN_ONLY_METHODS.has(request.method)) {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const result = await next();
  const { headers } = result.response;
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  return result;
});

export const startInstance = createStart(() => ({
  requestMiddleware: [sameOrigin, adminHeaders],
}));
