import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';
import { sendEmail, type MailConfig } from './email';
import { isAllowedOrigin, readLimitedText } from './http';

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
type SubmissionError = { kind: 'invalid' | 'unavailable' | 'delivery' };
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

function deliver({ submission, config }: { submission: Submission; config: MailConfig }) {
  return Effect.gen(function* () {
    const digest = yield* Effect.promise(() =>
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(submission))),
    );
    const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    yield* sendEmail({
      config,
      idempotencyKey: `contact/${submission.submissionId}/${fingerprint}`,
      message: {
        to: ['contact@essorsystems.com'],
        reply_to: submission.email,
        subject: 'Nouvelle prise de contact — Essor Systems',
        text: [
          `Nom : ${submission.name}`,
          `Entreprise : ${submission.company}`,
          `Adresse électronique : ${submission.email}`,
          `Téléphone : ${submission.phone}`,
          '',
          submission.message,
        ].join('\n'),
      },
    });
  });
}

export async function submitContact({
  request,
  config,
  publicOrigin,
}: {
  request: Request;
  config: MailConfig;
  publicOrigin?: string | undefined;
}): Promise<{ state: ContactState; fields: ContactFields; visitId: string | null }> {
  let fields = emptyContactFields();
  let visitId: string | null = null;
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
    // Bots filling the invisible field get no email and no delivery confirmation.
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
    yield* deliver({ submission: { ...submission, phone: phone.number }, config });
  });
  const state = await Effect.runPromise(
    program.pipe(
      Effect.match({
        onSuccess: (): ContactState => ({ kind: 'success' }),
        onFailure: (error): ContactState => {
          switch (error.kind) {
            case 'invalid':
              return {
                kind: 'error',
                status: 400,
                message:
                  'Vérifiez votre adresse électronique et votre numéro de téléphone. Votre message doit contenir entre 10 et 5 000 caractères.',
              };
            case 'unavailable':
              return {
                kind: 'error',
                status: 503,
                message:
                  'Le formulaire est momentanément indisponible. Vous pouvez nous écrire directement à contact@essorsystems.com.',
              };
            case 'delivery':
              return {
                kind: 'error',
                status: 502,
                message:
                  'L’envoi n’a pas pu être confirmé. Réessayez dans un instant ou écrivez à contact@essorsystems.com.',
              };
          }
        },
      }),
    ),
  );
  return { state, fields, visitId };
}
