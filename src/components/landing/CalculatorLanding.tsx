import { ArrowDown } from '@lucide/solid';
import * as stylex from '@stylexjs/stylex';
import { createSignal } from 'solid-js';
import { count, plural } from '~/shared/format';
import { base } from '~/styles/base.stylex';
import { calculator } from '~/styles/calculator.stylex';
import { ContactForm } from '../ContactForm';
import { Icon } from '../Icon';
import type { LandingProps } from './props';

const WORKED_DAYS = 218;
const WEEK_HOURS = 35;

function Slider(props: {
  id: string;
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div {...stylex.attrs(base.element, calculator.control)}>
      <div {...stylex.attrs(base.element, calculator.controlHead)}>
        <label for={props.id} {...stylex.attrs(base.element, calculator.label)}>
          {props.label}
        </label>
        <span aria-hidden="true" {...stylex.attrs(base.element, calculator.value)}>
          {props.value} {props.unit}
        </span>
      </div>
      <input
        {...stylex.attrs(base.element, base.control, calculator.slider)}
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        aria-valuetext={`${props.value} ${props.unit}`}
        onInput={(event) => props.onChange(Number(event.currentTarget.value))}
      />
    </div>
  );
}

/**
 * Version C: visitors work out how much time their own team loses each year, then carry that
 * estimate into the contact form. The figures are arithmetic on their answers, not a promise.
 */
export function CalculatorLanding(props: LandingProps) {
  const [people, setPeople] = createSignal(5);
  const [minutes, setMinutes] = createSignal(30);
  const hours = () => Math.round((people() * minutes() * WORKED_DAYS) / 60);
  const weeks = () => Math.round(hours() / WEEK_HOURS);

  // Writes the estimate into the message, never over something the visitor typed. It does not
  // focus the field, which would count as the visitor starting the form.
  let written = '';
  const carryOver = () => {
    const message = document.querySelector<HTMLTextAreaElement>('#contact textarea');
    if (!message || (message.value !== '' && message.value !== written)) return;
    written = `Nous estimons perdre environ ${count.format(hours())} heures par an (${plural(people(), 'personne')}, ${minutes()} minutes par jour). Nous aimerions simplifier : `;
    message.value = written;
  };

  return (
    <div {...stylex.attrs(base.element, calculator.page)}>
      <section {...stylex.attrs(base.element)} aria-labelledby="hero-title">
        <h1 id="hero-title" {...stylex.attrs(base.element, base.text, calculator.headline)}>
          Combien d’heures votre exploitation perd-elle chaque année ?
        </h1>
        <p {...stylex.attrs(base.element, base.text, calculator.lead)}>
          Ressaisies, appels pour savoir où en est une livraison, documents à retrouver : faites le
          compte en deux réglages.
        </p>
        <div {...stylex.attrs(base.element, calculator.machine)}>
          <div {...stylex.attrs(base.element, calculator.controls)}>
            <Slider
              id="people"
              label="Personnes concernées"
              value={people()}
              unit={people() > 1 ? 'personnes' : 'personne'}
              min={1}
              max={50}
              step={1}
              onChange={setPeople}
            />
            <Slider
              id="minutes"
              label="Temps perdu par personne et par jour"
              value={minutes()}
              unit="min"
              min={5}
              max={120}
              step={5}
              onChange={setMinutes}
            />
          </div>
          <div {...stylex.attrs(base.element, calculator.result)}>
            <span {...stylex.attrs(base.element, calculator.resultCaption)}>
              Temps perdu chaque année
            </span>
            <output for="people minutes" {...stylex.attrs(base.element)}>
              <span {...stylex.attrs(base.element, calculator.total)}>
                {count.format(hours())} h
              </span>
              <span {...stylex.attrs(base.element, calculator.weeks)}>
                soit {plural(weeks(), 'semaine')} de travail à {WEEK_HOURS} heures
              </span>
            </output>
            <a
              href="#contact"
              onClick={carryOver}
              {...stylex.attrs(base.element, base.link, calculator.cta)}
            >
              Parlons de ces heures <Icon of={ArrowDown} size={17} />
            </a>
          </div>
        </div>
        <p {...stylex.attrs(base.element, base.text, calculator.assumption)}>
          Estimation calculée à partir de vos réponses, sur {WORKED_DAYS} jours travaillés par an.
        </p>
      </section>
      <ContactForm
        initial={props.state}
        fields={props.fields}
        visitId={props.visitId}
        intro="Dites-nous où part ce temps : nous vous rappelons au numéro indiqué."
        submitLabel="Être rappelé en 60 secondes"
      />
    </div>
  );
}
