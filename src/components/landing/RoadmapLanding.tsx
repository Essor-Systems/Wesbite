import { ArrowDown, FileText, MapPin, PencilLine, PhoneCall, Truck, Wrench } from '@lucide/solid';
import * as stylex from '@stylexjs/stylex';
import { For } from 'solid-js';
import { base } from '~/styles/base.stylex';
import { roadmap } from '~/styles/roadmap.stylex';
import { ContactForm } from '../ContactForm';
import { Icon } from '../Icon';
import type { LandingProps } from './props';

const stops = [
  {
    icon: PencilLine,
    marker: 'Départ',
    title: 'Vous décrivez votre besoin.',
    text: 'Un processus qui vous fait perdre du temps, des outils qui ne se parlent pas, une idée à concrétiser : quelques lignes suffisent.',
  },
  {
    icon: PhoneCall,
    marker: 'Étape 2',
    title: 'Nous vous rappelons.',
    text: 'Au numéro que vous indiquez. L’appel ne vous engage à rien.',
  },
  {
    icon: FileText,
    marker: 'Étape 3',
    title: 'Vous recevez une proposition claire.',
    text: 'Elle part de ce que vous nous avez décrit, pas d’un catalogue de fonctionnalités.',
  },
  {
    icon: Wrench,
    marker: 'Étape 4',
    title: 'Nous concevons autour de vous.',
    text: 'Nous partons de vos outils et de vos processus actuels : le logiciel s’y adapte, et non l’inverse.',
  },
];

/** Version D: the project told as a delivery route, with the contact form as its destination. */
export function RoadmapLanding(props: LandingProps) {
  return (
    <>
      <section {...stylex.attrs(base.element, roadmap.hero)} aria-labelledby="hero-title">
        <h1 id="hero-title" {...stylex.attrs(base.element, base.text, roadmap.headline)}>
          Votre logiciel transport, livré sans détour.
        </h1>
        <p {...stylex.attrs(base.element, base.text, roadmap.lead)}>
          Des outils sur mesure pour les transporteurs français et européens. Voici l’itinéraire.
        </p>
        <a href="#contact" {...stylex.attrs(base.element, base.link, roadmap.cta)}>
          Aller droit à destination <Icon of={ArrowDown} size={17} />
        </a>
      </section>
      <section {...stylex.attrs(base.element, roadmap.trip)} aria-label="Les étapes d’un projet">
        <div {...stylex.attrs(base.element, roadmap.road)} aria-hidden="true">
          <span {...stylex.attrs(base.element, roadmap.truck)}>
            <Icon of={Truck} size={22} />
          </span>
        </div>
        <ol {...stylex.attrs(base.element, roadmap.stops)}>
          <For each={stops}>
            {(stop) => (
              <li {...stylex.attrs(base.element, roadmap.stop)}>
                <span {...stylex.attrs(base.element, roadmap.marker)}>
                  <Icon of={stop.icon} size={18} />
                  {stop.marker}
                </span>
                <h2 {...stylex.attrs(base.element, base.text, roadmap.stopTitle)}>{stop.title}</h2>
                <p {...stylex.attrs(base.element, base.text, roadmap.stopText)}>{stop.text}</p>
              </li>
            )}
          </For>
        </ol>
      </section>
      <p {...stylex.attrs(base.element, base.text, roadmap.destination)}>
        <Icon of={MapPin} size={28} />
        Destination : votre exploitation, simplifiée.
      </p>
      <ContactForm
        initial={props.state}
        fields={props.fields}
        visitId={props.visitId}
        intro="Première étape : dites-nous ce que vous aimeriez simplifier."
        submitLabel="Prendre la route"
      />
    </>
  );
}
