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
export type ContactState =
  | { kind: 'idle' }
  | { kind: 'success' }
  | { kind: 'error'; status: number; message: string };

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
  invalid: {
    kind: 'error',
    status: 400,
    message:
      'Vérifiez votre adresse électronique et votre numéro de téléphone. Votre message doit contenir entre 10 et 5 000 caractères.',
  },
  unavailable: {
    kind: 'error',
    status: 503,
    message:
      'Le formulaire est momentanément indisponible. Vous pouvez nous écrire directement à contact@essorsystems.com.',
  },
} as const satisfies Record<string, Extract<ContactState, { kind: 'error' }>>;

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
