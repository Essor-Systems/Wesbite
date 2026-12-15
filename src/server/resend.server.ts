import { Context, Effect, Layer, Schema } from 'effect';
import { SITE_NAME } from '../shared/site';

export interface ResendConfig {
  readonly apiKey: string | undefined;
  readonly from: string | undefined;
}

export interface ResendMessage {
  readonly to: ReadonlyArray<string>;
  readonly replyTo?: string;
  readonly subject: string;
  readonly text: string;
}

export class ResendError extends Schema.TaggedError<ResendError>()('ResendError', {
  kind: Schema.Literals(['unavailable', 'delivery']),
  detail: Schema.String,
}) {}

const ProviderReceipt = Schema.Struct({
  id: Schema.String.check(Schema.isMinLength(1)),
});

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 10_000;

function formatFromAddress(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.includes('<') ? trimmed : `${SITE_NAME} <${trimmed}>`;
}

/** Sends contact emails through Resend's HTTP API and confirms the receipt ID. */
export class ResendMailer extends Context.Service<
  ResendMailer,
  {
    send(input: {
      readonly idempotencyKey: string;
      readonly message: ResendMessage;
    }): Effect.Effect<string, ResendError>;
  }
>()('essor/ResendMailer') {
  static readonly layer = (config: ResendConfig): Layer.Layer<ResendMailer> =>
    Layer.succeed(
      ResendMailer,
      ResendMailer.of({
        send: ({ idempotencyKey, message }) =>
          Effect.gen(function* () {
            const apiKey = config.apiKey?.trim();
            const from = config.from?.trim();
            if (!apiKey || !from) {
              return yield* new ResendError({
                kind: 'unavailable',
                detail: 'Missing RESEND_API_KEY or CONTACT_FROM_EMAIL',
              });
            }

            const payload = {
              from: formatFromAddress(from),
              to: [...message.to],
              ...(message.replyTo ? { reply_to: message.replyTo } : {}),
              subject: message.subject,
              text: message.text,
            };

            const rawReceipt = yield* Effect.tryPromise({
              try: async () => {
                const response = await fetch(RESEND_ENDPOINT, {
                  method: 'POST',
                  signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
                  headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'Idempotency-Key': idempotencyKey,
                  },
                  body: JSON.stringify(payload),
                });
                if (!response.ok) {
                  throw new Error(`Resend HTTP ${response.status}`);
                }
                const data: unknown = await response.json();
                return data;
              },
              catch: (error) =>
                new ResendError({
                  kind: 'delivery',
                  detail: error instanceof Error ? error.message : 'Resend request failed',
                }),
            });

            const receipt = yield* Schema.decodeUnknownEffect(ProviderReceipt)(rawReceipt).pipe(
              Effect.mapError(
                () =>
                  new ResendError({
                    kind: 'delivery',
                    detail: 'Resend returned an unexpected response payload',
                  }),
              ),
            );

            return receipt.id;
          }),
      }),
    );
}
