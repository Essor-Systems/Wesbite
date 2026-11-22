import { createMiddleware } from '@tanstack/solid-start';
import { getRequest, setResponseStatus } from '@tanstack/solid-start/server';
import { Option } from 'effect';
import { AdminAccess } from '~/server/access.server';
import { runServer } from '~/server/runtime.server';

/**
 * Second check, behind the route guard: every admin server function verifies the Cloudflare
 * Access token itself, so the data stays protected if a route changes or is bypassed.
 */
export const requireAdmin = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const admin = await runServer(AdminAccess.use((access) => access.identify(getRequest())));
  if (Option.isNone(admin)) {
    setResponseStatus(403);
    throw new Error('Forbidden');
  }
  return next({ context: { admin: admin.value } });
});
