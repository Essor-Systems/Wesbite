import { createFileRoute, Outlet, redirect } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { Loading } from 'solid-js';
import { Site } from '~/components/Site';
import { getAdmin } from '~/functions/admin.functions';
import { ADMIN_DESCRIPTION, seo } from '~/lib/seo';
import { LOGIN_PATH } from '~/shared/admin';
import { admin } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';

/**
 * Everything under /admin. Sign-in is Cloudflare Access's job: the guard only sends people it
 * did not let through to the explanation page. Each server function checks the token again.
 */
export const Route = createFileRoute('/admin')({
  beforeLoad: async () => {
    const identity = await getAdmin();
    if (!identity) throw redirect({ to: LOGIN_PATH, statusCode: 303 });
    return { admin: identity };
  },
  head: () =>
    seo({ title: 'Administration — Essor Systems', description: ADMIN_DESCRIPTION, noindex: true }),
  component: () => (
    <Site frame="bare">
      <div {...stylex.attrs(base.element, admin.shell)}>
        <Loading>
          <Outlet />
        </Loading>
      </div>
    </Site>
  ),
});
