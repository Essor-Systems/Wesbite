import { Context, Effect, Layer, Schema } from 'effect';

export interface OutgoingEmail {
  from: { email: string; name: string };
  to: string;
  replyTo: string;
  subject: string;
  text: string;
}

/** The subset of Cloudflare's `SendEmail` binding the site uses. */
export interface EmailBinding {
  send(message: OutgoingEmail): Promise<unknown>;
}

/** The email binding rejected the message; `code` is a short identifier such as `E_RATE_LIMIT`. */
export class MailerError extends Schema.TaggedError<MailerError>()('MailerError', {
  code: Schema.String,
}) {}

/** Error codes from the email binding are short identifiers such as `E_RATE_LIMIT_EXCEEDED`. */
export function errorCode(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  return /^[A-Z0-9_]{1,60}$/.test(code) ? code : 'SEND_FAILED';
}

/** Notifications are either off, or on with everything needed to send: never half-configured. */
export type MailerState =
  | { readonly enabled: false }
  | {
      readonly enabled: true;
      /** The configured sender address. */
      readonly sender: string;
      send(email: OutgoingEmail): Effect.Effect<void, MailerError>;
    };

/**
 * Notifies the team by email. Both the binding and the sender address are needed; without them
 * the mailer is disabled and messages wait in the database, listed in /admin/messages.
 */
export class Mailer extends Context.Service<Mailer, MailerState>()('essor/Mailer') {
  static readonly layer = (binding: EmailBinding | undefined, sender: string | undefined) =>
    Layer.succeed(
      Mailer,
      binding && sender
        ? Mailer.of({
            enabled: true,
            sender,
            send: (email) =>
              Effect.tryPromise({
                try: () => binding.send(email),
                catch: (error) => new MailerError({ code: errorCode(error) }),
              }).pipe(Effect.asVoid),
          })
        : Mailer.of({ enabled: false }),
    );
}
