import { LogOut } from '@lucide/solid';
import { Link } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { For, Show } from 'solid-js';
import { ACCESS_LOGOUT_PATH, type AdminIdentity } from '~/shared/admin';
import { admin } from '~/styles/admin.stylex';
import { base } from '~/styles/base.stylex';
import { Icon } from '../Icon';

const sections = [
  { id: 'results', to: '/admin', label: 'Résultats A/B' },
  { id: 'messages', to: '/admin/messages', label: 'Messages' },
  { id: 'erasure', to: '/admin/donnees', label: 'Données personnelles' },
] as const;

export type AdminSection = (typeof sections)[number]['id'];

/** The page title, the signed-in account, and the navigation between the admin pages. */
export function AdminHeader(props: {
  title: string;
  subtitle: string;
  identity: AdminIdentity;
  current: AdminSection;
}) {
  return (
    <>
      <header {...stylex.attrs(base.element, admin.header)}>
        <div {...stylex.attrs(base.element)}>
          <h1 {...stylex.attrs(base.element, base.text, admin.title)}>{props.title}</h1>
          <p {...stylex.attrs(base.element, base.text, admin.muted)}>{props.subtitle}</p>
        </div>
        <div {...stylex.attrs(base.element, admin.account)}>
          <span {...stylex.attrs(base.element)}>
            <span {...stylex.attrs(base.element, admin.muted)}>{props.identity.email}</span>
          </span>
          <Show when={props.identity.source === 'access'}>
            <a
              href={ACCESS_LOGOUT_PATH}
              {...stylex.attrs(base.element, base.link, admin.ghostButton)}
            >
              <Icon of={LogOut} /> Se déconnecter
            </a>
          </Show>
        </div>
      </header>

      <nav aria-label="Administration" {...stylex.attrs(base.element, admin.periods)}>
        <For each={sections}>
          {(section) => (
            <Link
              to={section.to}
              activeOptions={{ exact: true }}
              aria-current={section.id === props.current ? 'page' : undefined}
              {...stylex.attrs(
                base.element,
                base.link,
                admin.period,
                section.id === props.current && admin.periodActive,
              )}
            >
              {section.label}
            </Link>
          )}
        </For>
      </nav>
    </>
  );
}
