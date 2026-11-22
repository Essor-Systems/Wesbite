import { ArrowRight } from '@lucide/solid';
import { Link } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { Icon } from '~/components/Icon';
import { Site } from '~/components/Site';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

export function NotFoundPage() {
  return (
    <Site>
      <title>Page introuvable — Essor Systems</title>
      <div {...stylex.attrs(base.element, s.prose)}>
        <p {...stylex.attrs(base.element, base.text, s.eyebrow)}>Erreur 404</p>
        <h1 {...stylex.attrs(base.element, base.text, s.title)}>Faisons demi-tour.</h1>
        <p {...stylex.attrs(base.element, base.text, s.lead)}>
          Cette page n’existe pas ou a changé d’adresse.
        </p>
        <div {...stylex.attrs(base.element, s.actions)}>
          <Link to="/" {...stylex.attrs(base.element, base.link, s.button)}>
            Retour à l’accueil <Icon of={ArrowRight} />
          </Link>
        </div>
      </div>
    </Site>
  );
}
