import { LockKeyhole } from '@lucide/solid';
import { Link } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { merge, Show, type ParentProps } from 'solid-js';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';
import { Icon } from './Icon';

/**
 * How the page is framed. `standard` has a navigation above the content; `overlay` is the
 * full-screen video page, whose navigation sits over the video; `bare` has no navigation, as on
 * the admin pages and every other version of the A/B test.
 */
export type SiteFrame = 'standard' | 'overlay' | 'bare';

/** The page frame: skip link, navigation, content and footer. */
export function Site(props: ParentProps<{ frame?: SiteFrame }>) {
  const options = merge({ frame: 'standard' as SiteFrame }, props);
  return (
    <>
      <a href="#contenu" {...stylex.attrs(base.element, base.link, s.skip)}>
        Aller au contenu
      </a>
      <Show when={options.frame !== 'bare'}>
        <Show
          when={options.frame === 'overlay'}
          fallback={
            <header {...stylex.attrs(base.element, s.container, s.header)}>
              <nav aria-label="Navigation principale" {...stylex.attrs(base.element, s.nav)}>
                <a href="/#about" {...stylex.attrs(base.element, base.link)}>
                  À propos
                </a>
                <a href="/#contact" {...stylex.attrs(base.element, base.link)}>
                  Contact
                </a>
              </nav>
            </header>
          }
        >
          <header {...stylex.attrs(base.element, s.landingHeader)}>
            <nav aria-label="Navigation principale" {...stylex.attrs(base.element, s.landingNav)}>
              <a href="/#about" {...stylex.attrs(base.element, base.link, s.landingNavLink)}>
                À propos
              </a>
              <a href="/#contact" {...stylex.attrs(base.element, base.link, s.landingNavLink)}>
                Contact
              </a>
            </nav>
          </header>
        </Show>
      </Show>
      <main
        id="contenu"
        {...stylex.attrs(base.element, base.anchor, options.frame !== 'overlay' && s.container)}
      >
        {options.children}
      </main>
      <footer {...stylex.attrs(base.element, s.container, s.footer)}>
        <span {...stylex.attrs(base.element)}>© {new Date().getFullYear()} Essor Systems</span>
        <div {...stylex.attrs(base.element, s.footerLinks)}>
          <Link to="/confidentialite" {...stylex.attrs(base.element, base.link)}>
            Confidentialité
          </Link>
          <a {...stylex.attrs(base.element, base.link)} href="mailto:contact@essorsystems.com">
            contact@essorsystems.com
          </a>
          <a {...stylex.attrs(base.element, base.link, s.footerAdmin)} href="/admin" rel="nofollow">
            <Icon of={LockKeyhole} size={14} />
            Administration
          </a>
        </div>
      </footer>
    </>
  );
}
