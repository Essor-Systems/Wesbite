/** The fields of a contact form post. */
export interface ContactFields {
  name: string;
  company: string;
  email: string;
  phone: string;
  /** The country (ISO 3166-1 alpha-2) the phone number is written for, such as `FR`. */
  phoneCountry: string;
  message: string;
  /** The form's UUID, so a resubmitted form is stored once. */
  submissionId: string;
}
/** Why a post was refused. Each reason has one HTTP status and one message for the visitor. */
export const CONTACT_FAILURES = {
  invalid: {
    status: 400,
    message:
      'Vérifiez votre adresse électronique et votre numéro de téléphone. Votre message doit contenir entre 10 et 5 000 caractères.',
  },
  unavailable: {
    status: 503,
    message:
      'Le formulaire est momentanément indisponible. Vous pouvez nous écrire directement à contact@essorsystems.com.',
  },
} as const;
export type ContactFailure = keyof typeof CONTACT_FAILURES;

/** What a post came to. The server only ever produces these two. */
export type ContactOutcome = { kind: 'success' } | { kind: 'error'; reason: ContactFailure };

/**
 * What the form shows. `idle` and `sending` exist only in the browser, and sending always ends in
 * an outcome, so the form cannot be left sending.
 *
 *   idle ──submit──▶ sending ──▶ success
 *                       ▲   └───▶ error ──submit──▶ sending
 */
export type ContactFormState = { kind: 'idle' } | { kind: 'sending' } | ContactOutcome;

/** What a page can load with: nothing posted yet, or the outcome of a post without JavaScript. */
export type InitialContactState = Exclude<ContactFormState, { kind: 'sending' }>;

export function emptyContactFields(submissionId: string = crypto.randomUUID()): ContactFields {
  return {
    name: '',
    company: '',
    email: '',
    phone: '',
    phoneCountry: 'FR',
    message: '',
    submissionId,
  };
}

export const CONTACT_ERRORS = {
  invalid: { kind: 'error', reason: 'invalid' },
  unavailable: { kind: 'error', reason: 'unavailable' },
} as const satisfies Record<ContactFailure, ContactOutcome>;

/** The `?contact=` value a post made without JavaScript redirects with: `sent`, or the reason. */
export type ContactRedirect = 'sent' | ContactFailure;

const REDIRECT_OUTCOMES = {
  sent: { kind: 'success' },
  ...CONTACT_ERRORS,
} as const satisfies Record<ContactRedirect, ContactOutcome>;

export const redirectOf = (outcome: ContactOutcome): ContactRedirect =>
  outcome.kind === 'success' ? 'sent' : outcome.reason;

export const outcomeOfRedirect = (redirect: ContactRedirect): ContactOutcome =>
  REDIRECT_OUTCOMES[redirect];

/** Parses the `?contact=` search parameter, ignoring any value that is not one of ours. */
export const parseContactRedirect = (value: unknown): ContactRedirect | undefined =>
  typeof value === 'string' && Object.hasOwn(REDIRECT_OUTCOMES, value)
    ? (value as ContactRedirect)
    : undefined;

/** Everything a contact post carries: the fields, the visit it came from, and the honeypot. */
export interface ContactPost {
  fields: ContactFields;
  visitId: string;
  /** The invisible field only bots fill in. */
  website: string;
}

/** Reads a post from form data or URL-encoded form fields, trimming the visible text fields. */
export function readContactPost(form: { get(name: string): unknown }): ContactPost {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    fields: {
      name: text('name'),
      company: text('company'),
      email: text('email'),
      phone: text('phone'),
      phoneCountry: text('phoneCountry'),
      message: text('message'),
      submissionId: text('submissionId'),
    },
    visitId: text('visitId'),
    website: text('website'),
  };
}
