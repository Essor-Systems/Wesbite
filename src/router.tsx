import { QueryClient } from '@tanstack/solid-query';
import { createRouter } from '@tanstack/solid-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/solid-router-ssr-query';
import { ErrorPage } from '~/components/ErrorPage';
import { NotFoundPage } from '~/components/NotFoundPage';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const queryClient = new QueryClient({
    // The admin dashboard refreshes by polling; these data change at most every few seconds.
    defaultOptions: { queries: { staleTime: 15_000 } },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    scrollRestoration: true,
  });
  // Server-fetched queries are streamed to the browser, so hydration does not fetch them again.
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module '@tanstack/solid-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
