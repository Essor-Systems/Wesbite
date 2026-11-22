import { Clock, Context, Effect, Layer } from 'effect';
import { and, count, desc, eq, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { VARIANT_LABELS } from '~/shared/experiment';
import {
  MAX_NOTIFY_ATTEMPTS,
  MESSAGE_RETENTION_MS,
  MESSAGES_ADMIN_URL,
  NOTIFY_WINDOW_MS,
  notificationOf,
  STALE_SENDING_MS,
  type MessageInbox,
  type NewMessage,
  type NotifyStatus,
  type ReceivedMessage,
  type SaveResult,
  type Settlement,
} from '~/shared/messages';
import { CONTACT_INBOX } from '~/shared/site';
import { dateTimeLong } from '~/shared/format';
import { type AdminSession } from './access.server';
import { Database, type DatabaseError } from './db.server';
import { contactMessages } from './db/schema';
import { Mailer, type OutgoingEmail } from './mailer.server';

const SEND_TIMEOUT_MS = 10_000;

/** What happened when the team notification for one message was attempted. */
export type NotifyOutcome = 'unconfigured' | 'skipped' | 'sent' | 'failed';

/** Header values come from the visitor, so line breaks and control characters are removed. */
const oneLine = (value: string) =>
  value
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function notificationEmail(message: ReceivedMessage, from: string): OutgoingEmail {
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
      `Reçue le : ${dateTimeLong.format(message.createdAt)}`,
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

const receivedColumns = {
  id: contactMessages.id,
  createdAt: contactMessages.createdAt,
  name: contactMessages.name,
  company: contactMessages.company,
  email: contactMessages.email,
  phone: contactMessages.phone,
  message: contactMessages.message,
  variant: contactMessages.variant,
  visitId: contactMessages.visitId,
};

const notificationColumns = {
  notifyStatus: contactMessages.notifyStatus,
  notifyAttempts: contactMessages.notifyAttempts,
  notifyError: contactMessages.notifyError,
};

/**
 * The states a notification can be claimed from. Every other state is either in flight (`sending`,
 * until it goes stale) or final (`sent`, or `failed` with no attempts left).
 */
const CLAIMABLE: ReadonlyArray<NotifyStatus> = ['pending', 'failed'];

/** The contact inbox: stored messages and their email notifications to the team. */
export class Messages extends Context.Service<
  Messages,
  {
    /** Stores a message once per submission ID. */
    save(message: NewMessage): Effect.Effect<SaveResult, DatabaseError>;
    /** The inbox, for admins only. */
    list(options?: { limit?: number }): Effect.Effect<MessageInbox, DatabaseError, AdminSession>;
    /**
     * Sends the team notification for one message, at most once at a time: the row is claimed by
     * marking it as sending before the email goes out. `skipped` means the message is already
     * sent, being sent, or out of attempts.
     */
    notify(id: string): Effect.Effect<NotifyOutcome, DatabaseError>;
    /** Retries notifications that are pending, failed, or were interrupted, oldest first. */
    notifyPending(
      limit?: number,
    ): Effect.Effect<Array<{ id: string; outcome: NotifyOutcome }>, DatabaseError>;
    purgeExpired: Effect.Effect<void, DatabaseError>;
  }
>()('essor/Messages') {
  static readonly layer: Layer.Layer<Messages, never, Database | Mailer> = Layer.effect(
    Messages,
    Effect.gen(function* () {
      const db = yield* Database;
      const mailer = yield* Mailer;

      const save = Effect.fn('Messages.save')(function* (message: NewMessage) {
        const now = yield* Clock.currentTimeMillis;
        const inserted = yield* db
          .insert(contactMessages)
          .values({ ...message, createdAt: now })
          .onConflictDoNothing()
          .returning({ id: contactMessages.id });
        return inserted.length > 0 ? ('stored' as const) : ('duplicate' as const);
      });

      const list = Effect.fn('Messages.list')(function* ({ limit = 200 }: { limit?: number } = {}) {
        const rows = yield* db
          .select({ ...receivedColumns, ...notificationColumns })
          .from(contactMessages)
          .orderBy(desc(contactMessages.createdAt))
          .limit(limit);
        const [total] = yield* db.select({ count: count() }).from(contactMessages);
        return {
          messages: rows.map(({ notifyStatus, notifyAttempts, notifyError, ...received }) => ({
            ...received,
            notification: notificationOf({ notifyStatus, notifyAttempts, notifyError }),
          })),
          total: total?.count ?? 0,
          notifying: mailer.enabled,
        };
      });

      /** Pending or failed messages with attempts left, and interrupted sends. */
      const due = (now: number) =>
        and(
          lt(contactMessages.notifyAttempts, MAX_NOTIFY_ATTEMPTS),
          or(
            inArray(contactMessages.notifyStatus, [...CLAIMABLE]),
            and(
              eq(contactMessages.notifyStatus, 'sending'),
              lt(contactMessages.notifyUpdatedAt, now - STALE_SENDING_MS),
            ),
          ),
        );

      const notify = Effect.fn('Messages.notify')(function* (id: string) {
        if (!mailer.enabled) return 'unconfigured' as const;
        const now = yield* Clock.currentTimeMillis;
        const [claimed] = yield* db
          .update(contactMessages)
          .set({
            notifyStatus: 'sending',
            notifyAttempts: sql`${contactMessages.notifyAttempts} + 1`,
            notifyUpdatedAt: now,
          })
          .where(and(eq(contactMessages.id, id), due(now)))
          .returning({ ...receivedColumns, attempt: contactMessages.notifyAttempts });
        if (!claimed) return 'skipped' as const;
        const outcome: Settlement = yield* mailer
          .send(notificationEmail(claimed, mailer.sender))
          .pipe(
            Effect.timeoutOrElse({
              duration: SEND_TIMEOUT_MS,
              orElse: () => Effect.fail({ code: 'TIMEOUT' }),
            }),
            Effect.match({
              onSuccess: (): Settlement => ({ status: 'sent', error: null }),
              onFailure: ({ code }): Settlement => ({ status: 'failed', error: code }),
            }),
          );
        const done = yield* Clock.currentTimeMillis;
        // Only the attempt that claimed the row may settle it: if this send outlived its claim and
        // another attempt took over, its result must not overwrite the newer state.
        yield* db
          .update(contactMessages)
          .set({ notifyStatus: outcome.status, notifyError: outcome.error, notifyUpdatedAt: done })
          .where(
            and(
              eq(contactMessages.id, id),
              eq(contactMessages.notifyStatus, 'sending'),
              eq(contactMessages.notifyAttempts, claimed.attempt),
            ),
          );
        if (outcome.status === 'failed') {
          yield* Effect.logError('Contact notification failed', outcome.error);
        }
        return outcome.status;
      });

      const notifyPending = Effect.fn('Messages.notifyPending')(function* (limit = 20) {
        if (!mailer.enabled) return [];
        const now = yield* Clock.currentTimeMillis;
        const pending = yield* db
          .select({ id: contactMessages.id })
          .from(contactMessages)
          .where(and(gte(contactMessages.createdAt, now - NOTIFY_WINDOW_MS), due(now)))
          .orderBy(contactMessages.createdAt)
          .limit(limit);
        const results: Array<{ id: string; outcome: NotifyOutcome }> = [];
        for (const { id } of pending) results.push({ id, outcome: yield* notify(id) });
        return results;
      });

      const purgeExpired = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        yield* db
          .delete(contactMessages)
          .where(lt(contactMessages.createdAt, now - MESSAGE_RETENTION_MS));
      }).pipe(Effect.withSpan('Messages.purgeExpired'));

      return Messages.of({ save, list, notify, notifyPending, purgeExpired });
    }),
  );
}
