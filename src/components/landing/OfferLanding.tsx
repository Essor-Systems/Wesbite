import * as stylex from '@stylexjs/stylex';
import { For } from 'solid-js';
import type { ContactFields, ContactState } from '~/shared/contact';
import { base } from '~/styles/base.stylex';
import { offer } from '~/styles/offer.stylex';
import { ContactForm } from '../ContactForm';

const objections = [
  {
    question: 'Combien cela va-t-il coûter ?',
    answer:
      'Vous nous décrivez votre besoin, puis nous vous répondons avec une proposition claire. L’appel ne vous engage à rien.',
  },
  {
    question: 'Mes équipes devront-elles tout réapprendre ?',
    answer:
      'Nous partons de vos outils et de vos processus actuels pour concevoir un logiciel qui s’y adapte, et non l’inverse.',
  },
  {
    question: 'Mon besoin est trop spécifique, non ?',
    answer:
      'C’est justement le principe du sur-mesure : nous concevons le logiciel autour de votre façon de travailler.',
  },
];

/** Version B: a conversion-focused page with the headline, a proof image, the form, and three objections. */
export function OfferLanding(props: {
  state: ContactState;
  fields: ContactFields;
  visitId: string;
}) {
  return (
    <div {...stylex.attrs(base.element, offer.page)}>
      <section {...stylex.attrs(base.element, offer.hero)} aria-labelledby="hero-title">
        <div {...stylex.attrs(base.element, offer.intro)}>
          <h1 id="hero-title" {...stylex.attrs(base.element, base.text, offer.headline)}>
            Simplifiez votre exploitation transport avec un logiciel conçu pour vous.
          </h1>
          <p {...stylex.attrs(base.element, base.text, offer.subheadline)}>
            Des outils sur mesure pour les transporteurs français et européens : vos équipes
            reliées, votre coordination interne fluidifiée.
          </p>
          <figure {...stylex.attrs(base.element, offer.figure)}>
            <picture {...stylex.attrs(base.element)}>
              <source srcset="/videos/truck-dark.jpg" media="(prefers-color-scheme: dark)" />
              <img
                {...stylex.attrs(base.element, offer.image)}
                src="/videos/truck-light.jpg"
                width="1280"
                height="720"
                alt="Vue aérienne d’un camion et de chariots élévateurs sur un site logistique"
                fetchpriority="high"
                decoding="async"
              />
            </picture>
          </figure>
        </div>
        <ContactForm
          initial={props.state}
          fields={props.fields}
          visitId={props.visitId}
          title="On vous rappelle en 60 secondes."
          intro="Dites-nous ce que vous aimeriez simplifier : nous vous rappelons au numéro indiqué."
          submitLabel="Être rappelé en 60 secondes"
          compact
        />
      </section>
      <section {...stylex.attrs(base.element)} aria-label="Questions fréquentes">
        <dl {...stylex.attrs(base.element, offer.objections)}>
          <For each={objections}>
            {({ question, answer }) => (
              <div {...stylex.attrs(base.element, offer.objection)}>
                <dt {...stylex.attrs(base.element, base.text, offer.question)}>{question}</dt>
                <dd {...stylex.attrs(base.element, base.text, offer.answer)}>{answer}</dd>
              </div>
            )}
          </For>
        </dl>
      </section>
    </div>
  );
}
