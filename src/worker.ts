import handler from '@tanstack/solid-start/server-entry';
import { scheduledJobs } from '~/server/jobs.server';
import { runServer } from '~/server/runtime.server';

/**
 * The Worker entry point (`main` in wrangler.jsonc): TanStack Start serves every request, and the
 * cron trigger retries team notifications that failed and deletes data past its retention. It is
 * not named `server.ts` because TanStack Start treats that file as its own server entry, whose
 * result keeps only `fetch`.
 */
export default {
  fetch: handler.fetch,
  scheduled(_controller: ScheduledController, _env: Cloudflare.Env, context: ExecutionContext) {
    context.waitUntil(runServer(scheduledJobs));
  },
};
