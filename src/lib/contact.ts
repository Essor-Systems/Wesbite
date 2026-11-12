import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';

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
type MailConfig = { apiKey: string | undefined; from: string | undefined };
type SubmissionError = { kind: 'invalid' | 'unavailable' | 'delivery' };
const MAX_BODY_BYTES = 24_000;
const ProviderReceipt = Schema.Struct({ id: Schema.String.check(Schema.isMinLength(1)) });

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

async function readForm(request: Request): Promise<URLSearchParams> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) throw new Error('Body too large');
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
    return new URLSearchParams(body);
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

function sendEmail({ submission, config }: { submission: Submission; config: MailConfig }) {
  return Effect.gen(function* () {
    if (!config.apiKey || !config.from) {
      return yield* Effect.fail({ kind: 'unavailable' } satisfies SubmissionError);
    }
    const receipt = yield* Effect.tryPromise({
      try: async () => {
        const digest = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(JSON.stringify(submission)),
        );
        const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('');
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': `contact/${submission.submissionId}/${fingerprint}`,
          },
          body: JSON.stringify({
            from: config.from,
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
          }),
        });
        if (!response.ok) throw new Error('Provider rejected submission');
        const data: unknown = await response.json();
        return data;
      },
      catch: (): SubmissionError => ({ kind: 'delivery' }),
    });
    yield* Schema.decodeUnknownEffect(ProviderReceipt)(receipt).pipe(
      Effect.mapError((): SubmissionError => ({ kind: 'delivery' })),
    );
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
}): Promise<{ state: ContactState; fields: ContactFields }> {
  let fields = emptyContactFields();
  const program = Effect.gen(function* () {
    const origin = request.headers.get('origin');
    if (
      (origin !== new URL(request.url).origin && origin !== publicOrigin) ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
    ) {
      return yield* Effect.fail({ kind: 'invalid' } satisfies SubmissionError);
    }
    const form = yield* Effect.tryPromise({
      try: () => readForm(request),
      catch: (): SubmissionError => ({ kind: 'invalid' }),
    });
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
    yield* sendEmail({ submission: { ...submission, phone: phone.number }, config });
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
  return { state, fields };
}
