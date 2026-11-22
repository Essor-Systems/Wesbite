import { Clock, Effect, Schema } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import * as SqlSchema from 'effect/sql/SqlSchema';
import { VARIANTS, VARIANT_LABELS, type Variant } from './experiment';

/** The team inbox. The Worker's email binding may only send here. */
export const CONTACT_INBOX = 'contact@essorsystems.com';
export const MESSAGES_ADMIN_URL = 'https://essorsystems.com/admin/messages';
/** 3 years, the CNIL guideline for keeping a prospect's details without further contact. */
export const MESSAGE_RETENTION_MS = 3 * 365 * 24 * 60 * 60_000;
/** The scheduled job retries failed notifications every 15 minutes, up to this many attempts. */
export const MAX_NOTIFY_ATTEMPTS = 8;
/** Older messages are no longer notified; they stay listed in /admin/messages. */
export const NOTIFY_WINDOW_MS = 3 * 24 * 60 * 60_000;
/** A notification still marked as sending after this long was interrupted, so it is retried. */
export const STALE_SENDING_MS = 10 * 60_000;
const SEND_TIMEOUT_MS = 10_000;

export type NotifyStatus = 'pending' | 'sending' | 'sent' | 'failed';

export type NewMessage = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
  variant: Variant | null;
  visitId: string | null;
};

/** The subset of Cloudflare's `SendEmail` binding the site uses. */
export interface Mailer {
  send(message: {
    from: { email: string; name: string };
    to: string;
    replyTo: string;
    subject: string;
    text: string;
  }): Promise<{ messageId: string }>;
}

/** Both are needed to notify the team; without them, messages wait in the database. */
export type NotifyConfig = { mailer: Mailer | undefined; from: string | undefined };

/**
 * Stores a message once per submission ID. Returns false when it was already stored, such as a
 * form submitted twice.
 */
export function saveMessage(message: NewMessage) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    const inserted = yield* sql<{ id: string }>`
      INSERT INTO contact_messages
        (id, created_at, name, company, email, phone, message, variant, visit_id)
      VALUES (${message.id}, ${now}, ${message.name}, ${message.company}, ${message.email},
        ${message.phone}, ${message.message}, ${message.variant}, ${message.visitId})
      ON CONFLICT (id) DO NOTHING
      RETURNING id`;
    return inserted.length > 0;
  });
}

const StoredMessage = Schema.Struct({
  id: Schema.String,
  created_at: Schema.Number,
  name: Schema.String,
  company: Schema.String,
  email: Schema.String,
  phone: Schema.String,
  message: Schema.String,
  variant: Schema.NullOr(Schema.Literals(VARIANTS)),
  visit_id: Schema.NullOr(Schema.String),
  notify_status: Schema.Literals(['pending', 'sending', 'sent', 'failed']),
  notify_attempts: Schema.Number,
  notify_error: Schema.NullOr(Schema.String),
});
export type StoredMessage = typeof StoredMessage.Type;

const dateTime = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
});

/** Header values come from the visitor, so line breaks and control characters are removed. */
const oneLine = (value: string) =>
  value
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function notificationEmail(message: StoredMessage, from: string) {
  return {
    from: { email: from, name: 'Site Essor Systems' },
    to: CONTACT_INBOX,
    replyTo: message.email,
    subject: `Nouvelle demande de contact : ${oneLine(message.name)} (${oneLine(message.company)})`,
    text: [
      'Nouvelle demande reçue sur essorsystems.com.',
      '',
      `Nom : ${message.name}`,
      `Entreprise : ${message.company}`,
      `Adresse électronique : ${message.email}`,
      `Téléphone : ${message.phone}`,
      `Reçue le : ${dateTime.format(message.created_at)}`,
      ...(message.variant ? [`Version de la page : ${VARIANT_LABELS[message.variant]}`] : []),
      '',
      message.message,
      '',
      '—',
      `Répondez à ce courriel pour écrire à ${oneLine(message.name)}.`,
      `Tous les messages : ${MESSAGES_ADMIN_URL}`,
    ].join('\n'),
  };
}

/** Error codes from the email binding are short identifiers such as `E_RATE_LIMIT_EXCEEDED`. */
function errorCode(error: unknown) {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  return /^[A-Z0-9_]{1,60}$/.test(code) ? code : 'SEND_FAILED';
}

/**
 * Sends the team notification for one message, at most once at a time: the row is claimed by
 * marking it as sending before the email goes out. Returns the resulting status, or `skipped`
 * when the message is already sent, being sent, or out of attempts.
 */
export function notifyMessage(id: string, config: NotifyConfig) {
  return Effect.gen(function* () {
    const { mailer, from } = config;
    if (!mailer || !from) return 'unconfigured' as const;
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    const claimed = yield* sql`
      UPDATE contact_messages
      SET notify_status = 'sending', notify_attempts = notify_attempts + 1,
        notify_updated_at = ${now}
      WHERE id = ${id}
        AND notify_attempts < ${MAX_NOTIFY_ATTEMPTS}
        AND (notify_status IN ('pending', 'failed')
          OR (notify_status = 'sending' AND notify_updated_at < ${now - STALE_SENDING_MS}))
      RETURNING *`;
    const [row] = claimed;
    if (!row) return 'skipped' as const;
    const message = yield* Schema.decodeUnknownEffect(StoredMessage)(row);
    const outcome = yield* Effect.tryPromise({
      try: () => mailer.send(notificationEmail(message, from)),
      catch: errorCode,
    }).pipe(
      Effect.timeoutOrElse({ duration: SEND_TIMEOUT_MS, orElse: () => Effect.fail('TIMEOUT') }),
      Effect.match({
        onSuccess: () => ({ status: 'sent' as const, error: null }),
        onFailure: (code) => ({ status: 'failed' as const, error: code }),
      }),
    );
    const done = yield* Clock.currentTimeMillis;
    yield* sql`
      UPDATE contact_messages
      SET notify_status = ${outcome.status}, notify_error = ${outcome.error},
        notify_updated_at = ${done}
      WHERE id = ${id}`;
    if (outcome.error) console.error('Contact notification failed', outcome.error);
    return outcome.status;
  });
}

/** Retries notifications that are pending, failed, or were interrupted, oldest first. */
export function notifyPendingMessages(config: NotifyConfig, limit = 20) {
  return Effect.gen(function* () {
    if (!config.mailer || !config.from) return [];
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    const due = yield* sql<{ id: string }>`
      SELECT id FROM contact_messages
      WHERE created_at >= ${now - NOTIFY_WINDOW_MS}
        AND notify_attempts < ${MAX_NOTIFY_ATTEMPTS}
        AND (notify_status IN ('pending', 'failed')
          OR (notify_status = 'sending' AND notify_updated_at < ${now - STALE_SENDING_MS}))
      ORDER BY created_at
      LIMIT ${limit}`;
    const results: Array<{ id: string; status: string }> = [];
    for (const { id } of due) {
      results.push({ id, status: yield* notifyMessage(id, config) });
    }
    return results;
  });
}

export function loadMessages({ limit = 200 }: { limit?: number } = {}) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const list = SqlSchema.findAll({
      Request: Schema.Struct({ limit: Schema.Number }),
      Result: StoredMessage,
      execute: (request) => sql`
        SELECT id, created_at, name, company, email, phone, message, variant, visit_id,
          notify_status, notify_attempts, notify_error
        FROM contact_messages
        ORDER BY created_at DESC
        LIMIT ${request.limit}`,
    });
    const [total] = yield* sql<{ count: number }>`SELECT COUNT(*) AS count FROM contact_messages`;
    return { messages: yield* list({ limit }), total: total?.count ?? 0 };
  });
}

export function purgeExpiredMessages() {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    yield* sql`DELETE FROM contact_messages WHERE created_at < ${now - MESSAGE_RETENTION_MS}`;
  });
}
