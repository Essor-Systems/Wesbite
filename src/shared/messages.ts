import type { Variant } from './experiment';

/** 3 years, the CNIL guideline for keeping a prospect's details without further contact. */
export const MESSAGE_RETENTION_MS = 3 * 365 * 24 * 60 * 60_000;
/** The scheduled job retries failed notifications every 15 minutes, up to this many attempts. */
export const MAX_NOTIFY_ATTEMPTS = 8;
/** Older messages are no longer notified; they stay listed in /admin/messages. */
export const NOTIFY_WINDOW_MS = 3 * 24 * 60 * 60_000;
/** A notification still marked as sending after this long was interrupted, so it is retried. */
export const STALE_SENDING_MS = 10 * 60_000;
export const MESSAGES_ADMIN_URL = 'https://essorsystems.com/admin/messages';

/** The `notify_status` column. The lifecycle each value belongs to is `Notification` below. */
export type NotifyStatus = 'pending' | 'sending' | 'sent' | 'failed';

/**
 * Where a message is in its team notification, with exactly the facts that state has.
 *
 *   pending ──claim──▶ sending ──▶ sent
 *      ▲                  │
 *      └── retry ◀── failed ◀┘   (failed with no attempts left is `abandoned`)
 *
 * `failed` always has an error code, `sent` never does, and "out of attempts" is its own state
 * rather than a comparison each reader has to remember.
 */
export type Notification =
  | { status: 'pending' }
  | { status: 'sending' }
  | { status: 'sent' }
  | { status: 'retrying'; error: string }
  | { status: 'abandoned'; error: string };

/** What the three notification columns of a row say. */
export interface NotificationColumns {
  notifyStatus: NotifyStatus;
  notifyAttempts: number;
  notifyError: string | null;
}

/** Reads the lifecycle state out of the columns, so no reader looks at the columns itself. */
export function notificationOf(row: NotificationColumns): Notification {
  switch (row.notifyStatus) {
    case 'pending':
    case 'sending':
    case 'sent':
      return { status: row.notifyStatus };
    case 'failed': {
      const error = row.notifyError ?? 'erreur';
      return row.notifyAttempts >= MAX_NOTIFY_ATTEMPTS
        ? { status: 'abandoned', error }
        : { status: 'retrying', error };
    }
    default:
      return row.notifyStatus satisfies never;
  }
}

/** How one attempt ended: a failure always has an error code, and a success never has one. */
export type Settlement = { status: 'sent'; error: null } | { status: 'failed'; error: string };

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

/** A message as it was received. */
export interface ReceivedMessage extends NewMessage {
  createdAt: number;
}

/** A message with where its team notification stands. */
export interface StoredMessage extends ReceivedMessage {
  notification: Notification;
}

/** `duplicate` means the submission ID was already stored, such as a form submitted twice. */
export type SaveResult = 'stored' | 'duplicate';

export interface MessageInbox {
  messages: StoredMessage[];
  total: number;
  /** Whether the team is emailed about new messages. */
  notifying: boolean;
}
