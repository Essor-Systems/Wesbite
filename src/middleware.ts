import { defineMiddleware } from 'astro:middleware';
import { Option } from 'effect';
import { currentAdmin, LOGIN_PATH } from './lib/admin-session';
import {
  EXPERIMENT_COOKIE_MAX_AGE,
  isUuid,
  parseVariant,
  pickVariant,
  VARIANT_COOKIE,
  VISITOR_COOKIE,
} from './lib/experiment';

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url, cookies } = context;
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/') {
    const secure = url.protocol === 'https:';
    // `?variant=` lets the team preview a specific version; it also becomes that browser's variant.
    const variant =
      parseVariant(url.searchParams.get('variant')) ??
      parseVariant(cookies.get(VARIANT_COOKIE)?.value) ??
      pickVariant();
    cookies.set(VARIANT_COOKIE, variant, {
      path: '/',
      maxAge: EXPERIMENT_COOKIE_MAX_AGE,
      sameSite: 'lax',
      httpOnly: true,
      secure,
    });
    const known = cookies.get(VISITOR_COOKIE)?.value;
    const visitorId = isUuid(known) ? known : crypto.randomUUID();
    if (!known) {
      cookies.set(VISITOR_COOKIE, visitorId, {
        path: '/',
        maxAge: EXPERIMENT_COOKIE_MAX_AGE,
        sameSite: 'lax',
        httpOnly: true,
        secure,
      });
    }
    context.locals.variant = variant;
    context.locals.visitorId = visitorId;
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    // The dashboard only reads data, so nothing under /admin accepts a form post.
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    // First check: Cloudflare Access must have signed this request for an @essorsystems.com
    // address or a member of the Cloudflare account. Each admin page verifies the token again before it reads any data.
    // The sign-in page is the only admin route that reads no data, so it stays open.
    const admin = await currentAdmin(request);
    if (Option.isSome(admin)) context.locals.admin = admin.value;
    else if (path !== LOGIN_PATH) return context.redirect(LOGIN_PATH, 303);
    const response = await next();
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  }

  return next();
});
