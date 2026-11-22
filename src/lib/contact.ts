import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';
import { isUuid, type Variant } from './experiment';
import { isAllowedOrigin, readLimitedText } from './http';
import { saveMessage } from './messages';

const shortText = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100));
export const ContactSubmission = Schema.Struct({
  name: shortText,
  company: shortText,
  email: Schema.String.check(
    Schema.isMaxLength(254),
    Schema.isPattern(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
  ),
  phone: Schema.String.check(Schema.isMaxLength(40), Schema.isPattern(/^\+?[0-9 .()-]+$/)),
  phoneCountry: Schema.String,
  message: Schema.String.check(Schema.isMinLength(10), Schema.isMaxLength(5000)),
  submissionId: Schema.String.check(Schema.isUUID(4)),
});

type Submission = typeof ContactSubmission.Type;
export type ContactFields = Pick<
  Submission,
  'name' | 'company' | 'email' | 'phone' | 'phoneCountry' | 'message' | 'submissionId'
>;
export type ContactState =
  | { kind: 'idle' }
  | { kind: 'success' }
  | { kind: 'error'; status: number; message: string };
type SubmissionError = { kind: 'invalid' | 'unavailable' };
const MAX_BODY_BYTES = 24_000;

export function emptyContactFields(): ContactFields {
  return {
    name: '',
    company: '',
    email: '',
    phone: '',
    phoneCountry: 'FR',
    message: '',
    submissionId: crypto.randomUUID(),
  };
}

const ERRORS: Record<SubmissionError['kind'], Extract<ContactState, { kind: 'error' }>> = {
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
};

/**
 * Validates a contact form post and stores the message. The visitor sees a success as soon as the
 * message is stored; the team is notified by email afterwards, using `messageId`.
 */
export function submitContact({
  request,
  publicOrigin,
  variant = null,
}: {
  request: Request;
  publicOrigin?: string | undefined;
  variant?: Variant | null;
}) {
  let fields = emptyContactFields();
  let visitId: string | null = null;
  let messageId: string | null = null;
  const program = Effect.gen(function* () {
    if (
      !isAllowedOrigin(request, publicOrigin) ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
    ) {
      return yield* Effect.fail({ kind: 'invalid' } satisfies SubmissionError);
    }
    const form = yield* Effect.tryPromise({
      try: async () => new URLSearchParams(await readLimitedText(request, MAX_BODY_BYTES)),
      catch: (): SubmissionError => ({ kind: 'invalid' }),
    });
    visitId = form.get('visitId');
    // Bots filling the invisible field get no stored message and no confirmation.
    if (form.get('website'))
      return yield* Effect.fail({ kind: 'invalid' } satisfies SubmissionError);
    fields = {
      name: (form.get('name') ?? '').trim(),
      company: (form.get('company') ?? '').trim(),
      email: (form.get('email') ?? '').trim(),
      phone: (form.get('phone') ?? '').trim(),
      phoneCountry: (form.get('phoneCountry') ?? '').trim(),
      message: (form.get('message') ?? '').trim(),
      submissionId: form.get('submissionId') ?? '',
    };
    const submission = yield* Schema.decodeUnknownEffect(ContactSubmission)(fields).pipe(
      Effect.mapError((): SubmissionError => ({ kind: 'invalid' })),
    );
    if (!isSupportedCountry(submission.phoneCountry)) {
      return yield* Effect.fail({ kind: 'invalid' } satisfies SubmissionError);
    }
    const phone = parsePhoneNumber(submission.phone, {
      defaultCountry: submission.phoneCountry,
      extract: false,
    });
    if (!phone?.isValid()) {
      return yield* Effect.fail({ kind: 'invalid' } satisfies SubmissionError);
    }
    // A resubmitted form keeps its submission ID, so it is stored and notified only once.
    const isNew = yield* saveMessage({
      id: submission.submissionId,
      name: submission.name,
      company: submission.company,
      email: submission.email,
      phone: phone.number,
      message: submission.message,
      variant,
      visitId: isUuid(visitId) ? visitId : null,
    }).pipe(
      Effect.tapError((error) => Effect.sync(() => console.error('Could not store', error))),
      Effect.mapError((): SubmissionError => ({ kind: 'unavailable' })),
    );
    if (isNew) messageId = submission.submissionId;
  });
  return program.pipe(
    Effect.match({
      onSuccess: (): ContactState => ({ kind: 'success' }),
      onFailure: (error): ContactState => ERRORS[error.kind],
    }),
    Effect.map((state) => ({ state, fields, visitId, messageId })),
  );
}
