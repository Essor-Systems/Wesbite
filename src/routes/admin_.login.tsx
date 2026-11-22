import { LogIn } from '@lucide/solid';
import { createFileRoute, redirect } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { Match, Show, Switch } from 'solid-js';
import { Icon } from '~/components/Icon';
import { Site } from '~/components/Site';
import { getAdmin, getLoginPage } from '~/functions/admin.functions';
import { ADMIN_DESCRIPTION, seo } from '~/lib/seo';
import { ACCESS_LOGOUT_PATH, ADMIN_DOMAIN } from '~/shared/admin';
import { admin } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

/**
 * Shown to anyone Cloudflare Access did not let through to /admin. It reads no data. Sign-in
 * runs through Access, which only sits in front of the public domain; there, Access shows its own
 * sign-in screen before this page is ever reached.
 */
export const Route = createFileRoute('/admin_/login')({
  beforeLoad: async () => {
    if (await getAdmin()) throw redirect({ to: '/admin', statusCode: 303 });
  },
  loader: () => getLoginPage(),
  head: () =>
    seo({
      title: 'Connexion — Administration Essor Systems',
      description: ADMIN_DESCRIPTION,
      noindex: true,
    }),
  component: Login,
});

function Login() {
  const page = Route.useLoaderData();
  return (
    <Site frame="bare">
      <div {...stylex.attrs(base.element, admin.authCard)}>
        <h1 {...stylex.attrs(base.element, base.text, admin.title)}>Administration</h1>
        <p {...stylex.attrs(base.element, base.text, admin.authText)}>
          Réservé à l’équipe : adresses @{ADMIN_DOMAIN} ou membres du compte Cloudflare d’Essor
          Systems.
        </p>

        <Switch>
          <Match when={page().state === 'unverified'}>
            <p {...stylex.attrs(base.element, base.text, admin.notice)} role="alert">
              Votre connexion n’a pas pu être vérifiée. Ce compte n’a peut-être pas accès à
              l’administration.
            </p>
            <p {...stylex.attrs(base.element, base.text, admin.notice)}>
              <a {...stylex.attrs(base.element, base.link, s.inlineLink)} href={ACCESS_LOGOUT_PATH}>
                Changer de compte
              </a>
            </p>
          </Match>
          <Match when={page().state === 'access-missing'}>
            <p {...stylex.attrs(base.element, base.text, admin.notice)} role="alert">
              La connexion n’est pas encore activée pour {page().host}/admin. Elle passe par
              Cloudflare Access, qui doit être configuré pour cette adresse.
            </p>
          </Match>
          <Match when={page().state === 'elsewhere'}>
            <a
              href={page().adminUrl}
              {...stylex.attrs(base.element, base.link, s.button, s.fullButton)}
            >
              Se connecter sur {page().host}
              <Icon of={LogIn} size={18} />
            </a>
            <p {...stylex.attrs(base.element, base.text, admin.notice)}>
              La connexion passe par Cloudflare Access, qui protège {page().host}/admin. Elle n’est
              pas disponible sur cette adresse.
            </p>
          </Match>
        </Switch>

        <Show when={page().dev}>
          <p {...stylex.attrs(base.element, base.text, admin.notice)}>
            En local, ajoutez{' '}
            <code {...stylex.attrs(base.element, admin.code)}>ADMIN_LOCAL_ACCESS=true</code> à{' '}
            <code {...stylex.attrs(base.element, admin.code)}>.dev.vars</code>, puis relancez{' '}
            <code {...stylex.attrs(base.element, admin.code)}>bun run dev</code> pour ouvrir le
            tableau de bord sans connexion.
          </p>
        </Show>
      </div>
    </Site>
  );
}
