import type { JSX } from '@solidjs/web';
import type { QueryClient } from '@tanstack/solid-query';
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';
import appCss from '~/styles/global.css?url';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'light dark' },
      { name: 'theme-color', content: '#fafafa', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#000000', media: '(prefers-color-scheme: dark)' },
    ],
    links: [
      // In `vite dev` StyleX serves its CSS from a virtual module; builds emit it into global.css.
      ...(import.meta.env.DEV ? [{ rel: 'stylesheet', href: '/virtual:stylex.css' }] : []),
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'icon',
        href: '/favicon-light.png',
        type: 'image/png',
        media: '(prefers-color-scheme: light)',
      },
      {
        rel: 'icon',
        href: '/favicon-dark.png',
        type: 'image/png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
  }),
  component: () => (
    <Document>
      <Outlet />
    </Document>
  ),
});

/** The HTML document every page, and every error page, is rendered into. */
export function Document(props: { children?: JSX.Element }) {
  return (
    <html lang="fr" {...stylex.attrs(base.element, base.document)}>
      <head>
        <HeadContent />
      </head>
      <body {...stylex.attrs(base.element, base.body, s.body)}>
        {props.children}
        <Scripts />
      </body>
    </html>
  );
}
