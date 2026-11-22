import { ArrowRight, Check } from '@lucide/solid';
import { Link } from '@tanstack/solid-router';
import { useServerFn } from '@tanstack/solid-start';
import * as stylex from '@stylexjs/stylex';
import { createSignal, For, merge, Show } from 'solid-js';
import { phoneCountries } from '~/lib/countries';
import { sendContact } from '~/functions/contact.functions';
import {
  CONTACT_ERRORS,
  CONTACT_FAILURES,
  type ContactFields,
  type ContactFormState,
  type InitialContactState,
} from '~/shared/contact';
import { base } from '~/styles/base.stylex';
import { offer } from '~/styles/offer.stylex';
import { s } from '~/styles/site.stylex';
import { Icon } from './Icon';

/**
 * The callback request form. It works without JavaScript, posting to /api/contact; with
 * JavaScript it sends the same post through a server function and updates in place, keeping
 * whatever the visitor typed when something needs fixing.
 */
export function ContactForm(props: {
  /** The outcome of a post made without JavaScript, shown when the page reloads. */
  initial: InitialContactState;
  fields: ContactFields;
  visitId: string;
  title?: string;
  intro?: string;
  submitLabel?: string;
  compact?: boolean;
}) {
  const options = merge(
    {
      title: 'On vous rappelle en 60 secondes.',
      intro: 'Mettez-nous au défi.',
      submitLabel: 'Lancer le défi',
      compact: false,
    },
    props,
  );
  const send = useServerFn(sendContact);
  const [state, setState] = createSignal<ContactFormState>(() => props.initial);

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    if (state().kind === 'sending') return;
    const form = new FormData(event.currentTarget);
    setState({ kind: 'sending' });
    // Every path ends in an outcome, so the form never stays in `sending`.
    setState(await send({ data: form }).catch(() => CONTACT_ERRORS.unavailable));
  };

  return (
    <section
      id="contact"
      {...stylex.attrs(
        base.element,
        base.anchor,
        options.compact ? offer.contactCompact : s.contact,
      )}
      aria-labelledby="form-title"
    >
      <div {...stylex.attrs(base.element, s.form)}>
        <Show
          when={state().kind !== 'success'}
          fallback={
            <div role="status" {...stylex.attrs(base.element, s.success)}>
              <Icon of={Check} size={32} />
              <h2
                id="form-title"
                {...stylex.attrs(base.element, base.text, base.anchor, s.sectionTitle)}
              >
                Défi reçu.
              </h2>
              <p {...stylex.attrs(base.element, base.text, s.proseText)}>
                Votre demande a bien été transmise. Nous vous rappellerons au numéro indiqué.
              </p>
            </div>
          }
        >
          <h2 id="form-title" {...stylex.attrs(base.element, base.text, base.anchor, s.formTitle)}>
            {options.title}
          </h2>
          <p {...stylex.attrs(base.element, base.text, s.formIntro)}>{options.intro}</p>
          <Show when={failureOf(state())}>
            {(failure) => (
              <p role="alert" {...stylex.attrs(base.element, base.text, s.message)}>
                {CONTACT_FAILURES[failure()].message}
              </p>
            )}
          </Show>
          <form
            {...stylex.attrs(base.element)}
            method="post"
            action="/api/contact"
            accept-charset="UTF-8"
            onSubmit={submit}
          >
            <input
              {...stylex.attrs(base.element, base.control)}
              type="hidden"
              name="submissionId"
              value={props.fields.submissionId}
            />
            <input
              {...stylex.attrs(base.element, base.control)}
              type="hidden"
              name="visitId"
              value={props.visitId}
            />
            <div {...stylex.attrs(base.element, s.hidden)} aria-hidden="true">
              <label {...stylex.attrs(base.element)} for="website">
                Laissez ce champ vide
              </label>
              <input
                {...stylex.attrs(base.element, base.anchor, base.control)}
                id="website"
                name="website"
                type="text"
                tabindex="-1"
                autocomplete="off"
              />
            </div>
            <div {...stylex.attrs(base.element, s.fields)}>
              <label {...stylex.attrs(base.element, s.field)} for="name">
                <span {...stylex.attrs(base.element, s.hidden)}>Votre nom</span>
                <input
                  {...stylex.attrs(base.element, base.anchor, base.control, s.input)}
                  id="name"
                  name="name"
                  autocomplete="name"
                  placeholder="Camille Dupont"
                  required
                  maxlength="100"
                />
              </label>
              <label {...stylex.attrs(base.element, s.field)} for="company">
                <span {...stylex.attrs(base.element, s.hidden)}>Votre entreprise</span>
                <input
                  {...stylex.attrs(base.element, base.anchor, base.control, s.input)}
                  id="company"
                  name="company"
                  autocomplete="organization"
                  placeholder="Nom de votre entreprise"
                  required
                  maxlength="100"
                />
              </label>
            </div>
            <label {...stylex.attrs(base.element, s.field)} for="email">
              <span {...stylex.attrs(base.element, s.hidden)}>Votre e-mail professionnel</span>
              <input
                {...stylex.attrs(base.element, base.anchor, base.control, s.input)}
                id="email"
                name="email"
                type="email"
                autocomplete="email"
                inputmode="email"
                placeholder="camille@entreprise.fr"
                required
                maxlength="254"
              />
            </label>
            <div {...stylex.attrs(base.element, s.phoneFields)}>
              <label {...stylex.attrs(base.element, s.field, s.phoneField)} for="phoneCountry">
                <span {...stylex.attrs(base.element, s.hidden)}>Pays du numéro de téléphone</span>
                <select
                  {...stylex.attrs(
                    base.element,
                    base.anchor,
                    base.control,
                    s.input,
                    s.phoneCountry,
                  )}
                  id="phoneCountry"
                  name="phoneCountry"
                  autocomplete="country"
                  required
                >
                  <For each={phoneCountries}>
                    {(country) => (
                      <option
                        {...stylex.attrs(base.element)}
                        value={country.code}
                        selected={props.fields.phoneCountry === country.code}
                      >
                        {country.flag} {country.name} (+{country.callingCode})
                      </option>
                    )}
                  </For>
                </select>
              </label>
              <label {...stylex.attrs(base.element, s.field, s.phoneField)} for="phone">
                <span {...stylex.attrs(base.element, s.hidden)}>Votre numéro de téléphone</span>
                <input
                  {...stylex.attrs(base.element, base.anchor, base.control, s.input)}
                  id="phone"
                  name="phone"
                  type="tel"
                  autocomplete="tel"
                  inputmode="tel"
                  placeholder="Votre numéro"
                  required
                  maxlength="40"
                />
              </label>
            </div>
            <label {...stylex.attrs(base.element, s.field)} for="message">
              <span {...stylex.attrs(base.element, s.hidden)}>Qu’aimeriez-vous simplifier ?</span>
              <textarea
                {...stylex.attrs(base.element, base.anchor, base.control, s.input, s.textarea)}
                id="message"
                name="message"
                rows="5"
                placeholder="Vos outils actuels, un processus qui vous fait perdre du temps, une idée à concrétiser…"
                required
                minlength="10"
                maxlength="5000"
              />
            </label>
            <button
              type="submit"
              disabled={state().kind === 'sending'}
              {...stylex.attrs(base.element, base.control, base.button, s.button, s.fullButton)}
            >
              {options.submitLabel} <Icon of={ArrowRight} size={17} />
            </button>
            <p {...stylex.attrs(base.element, base.text, s.privacyNote)}>
              Vos informations servent uniquement à répondre à votre demande.{' '}
              <Link to="/confidentialite" {...stylex.attrs(base.element, base.link, s.inlineLink)}>
                En savoir plus sur vos données.
              </Link>
            </p>
          </form>
        </Show>
      </div>
    </section>
  );
}

const failureOf = (state: ContactFormState) => (state.kind === 'error' ? state.reason : undefined);
