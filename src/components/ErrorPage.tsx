import { ArrowRight } from '@lucide/solid';
import { Link, type ErrorComponentProps } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { Icon } from '~/components/Icon';
import { Site } from '~/components/Site';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

/** Shown when a page fails to load. The error itself is only logged, never shown. */
export function ErrorPage(props: ErrorComponentProps) {
  console.error(props.error);
  return (
    <Site>
      <title>Une erreur est survenue — Essor Systems</title>
      <div {...stylex.attrs(base.element, s.prose)} role="alert">
        <p {...stylex.attrs(base.element, base.text, s.eyebrow)}>Erreur</p>
        <h1 {...stylex.attrs(base.element, base.text, s.title)}>Un imprévu.</h1>
        <p {...stylex.attrs(base.element, base.text, s.lead)}>
          Cette page n’a pas pu se charger. Réessayez dans un instant, ou écrivez-nous à
          contact@essorsystems.com.
        </p>
        <div {...stylex.attrs(base.element, s.actions)}>
          <button
            type="button"
            onClick={() => props.reset()}
            {...stylex.attrs(base.element, base.control, base.button, s.button)}
          >
            Réessayer
          </button>
          <Link to="/" {...stylex.attrs(base.element, base.link, s.button)}>
            Retour à l’accueil <Icon of={ArrowRight} />
          </Link>
        </div>
      </div>
    </Site>
  );
}
