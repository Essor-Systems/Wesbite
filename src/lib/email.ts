import { Effect, Schema } from 'effect';

export type MailConfig = { apiKey: string | undefined; from: string | undefined };
export type EmailError = { kind: 'unavailable' | 'delivery' };

const ProviderReceipt = Schema.Struct({ id: Schema.String.check(Schema.isMinLength(1)) });

/** Sends one email through Resend and confirms the provider accepted it. */
export function sendEmail({
  config,
  idempotencyKey,
  message,
}: {
  config: MailConfig;
  idempotencyKey: string;
  message: { to: string[]; subject: string; text: string; reply_to?: string };
}): Effect.Effect<void, EmailError> {
  return Effect.gen(function* () {
    const { apiKey, from } = config;
    if (!apiKey || !from) {
      return yield* Effect.fail({ kind: 'unavailable' } satisfies EmailError);
    }
    const receipt = yield* Effect.tryPromise({
      try: async () => {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({ from, ...message }),
        });
        if (!response.ok) throw new Error('Provider rejected email');
        const data: unknown = await response.json();
        return data;
      },
      catch: (): EmailError => ({ kind: 'delivery' }),
    });
    yield* Schema.decodeUnknownEffect(ProviderReceipt)(receipt).pipe(
      Effect.mapError((): EmailError => ({ kind: 'delivery' })),
    );
  });
}
