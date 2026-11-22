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

export interface StoredMessage {
  id: string;
  createdAt: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  message: string;
  variant: Variant | null;
  visitId: string | null;
  notifyStatus: NotifyStatus;
  notifyAttempts: number;
  notifyError: string | null;
}

export interface MessageInbox {
  messages: StoredMessage[];
  total: number;
  /** Whether the team is emailed about new messages. */
  notifying: boolean;
}
