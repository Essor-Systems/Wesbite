import { createFileRoute } from '@tanstack/solid-router';
import * as stylex from '@stylexjs/stylex';
import { Site } from '~/components/Site';
import { seo } from '~/lib/seo';
import { base } from '~/styles/base.stylex';
import { s } from '~/styles/site.stylex';

export const Route = createFileRoute('/confidentialite')({
  head: () =>
    seo({
      title: 'Confidentialité — Essor Systems',
      description:
        'Comment Essor Systems traite les informations transmises par son formulaire de contact.',
      path: '/confidentialite',
    }),
  component: Privacy,
});

function Privacy() {
  return (
    <Site>
      <article {...stylex.attrs(base.element, s.prose)}>
        <p {...stylex.attrs(base.element, base.text, s.eyebrow)}>Vos données</p>
        <h1 {...stylex.attrs(base.element, base.text, s.sectionTitle)}>Confidentialité</h1>
        <h2 {...stylex.attrs(base.element, base.text, s.cardTitle, s.proseText)}>
          Quand vous nous contactez
        </h2>
        <p {...stylex.attrs(base.element, base.text, s.proseText)}>
          Essor Systems reçoit votre nom, votre entreprise, votre adresse électronique, votre numéro
          de téléphone et votre message afin de vous rappeler, de répondre à votre demande et
          d’échanger sur votre projet. Ces informations ne sont pas utilisées pour vous inscrire à
          une liste de diffusion.
        </p>
        <h2 {...stylex.attrs(base.element, base.text, s.cardTitle, s.proseText)}>
          Conservation du message
        </h2>
        <p {...stylex.attrs(base.element, base.text, s.proseText)}>
          Votre message est enregistré dans une base de données hébergée par Cloudflare, et nous
          pouvons en recevoir une copie dans notre messagerie. Il est accessible aux seules
          personnes chargées de traiter votre demande et aux prestataires nécessaires à
          l’hébergement du site et de notre messagerie. Il est supprimé automatiquement 3 ans après
          son envoi.
        </p>
        <h2 {...stylex.attrs(base.element, base.text, s.cardTitle, s.proseText)}>Navigation</h2>
        <p {...stylex.attrs(base.element, base.text, s.proseText)}>
          Ce site n’utilise ni cookies publicitaires ni outils de mesure tiers. Le site utilise les
          polices disponibles sur votre appareil. Votre préférence de thème est appliquée
          directement par votre navigateur.
        </p>
        <h2 {...stylex.attrs(base.element, base.text, s.cardTitle, s.proseText)}>
          Mesure d’audience et test de la page d’accueil
        </h2>
        <p {...stylex.attrs(base.element, base.text, s.proseText)}>
          Nous comparons plusieurs versions de la page d’accueil. Deux cookies internes au site,
          conservés 13 mois au plus, retiennent la version qui vous est présentée et un identifiant
          aléatoire de navigateur. Sur cette page, nous enregistrons votre visite, les liens
          cliqués, la profondeur de défilement, le temps passé et l’utilisation du formulaire (les
          champs remplis, jamais leur contenu). Ces mesures servent uniquement à savoir quelle
          version est la plus utile. Elles ne contiennent ni votre adresse IP ni ce que vous
          saisissez, ne sont pas croisées avec d’autres données, ne sont pas transmises à des tiers
          et sont supprimées après 25 mois. Elles sont hébergées par Cloudflare.
        </p>
        <h2 {...stylex.attrs(base.element, base.text, s.cardTitle, s.proseText)}>
          Une question ou une demande concernant vos données ?
        </h2>
        <p {...stylex.attrs(base.element, base.text, s.proseText)}>
          Écrivez-nous à{' '}
          <a
            href="mailto:contact@essorsystems.com"
            {...stylex.attrs(base.element, base.link, s.inlineLink)}
          >
            contact@essorsystems.com
          </a>{' '}
          pour toute question, ou pour demander l’accès, la rectification ou la suppression des
          informations que vous nous avez transmises. Une suppression efface vos messages et la
          mesure d’audience liée à vos visites. Nous répondons dans un délai d’un mois. Vous pouvez
          aussi adresser une réclamation à la CNIL.
        </p>
      </article>
    </Site>
  );
}
