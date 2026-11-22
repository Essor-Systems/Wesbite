import { describe, expect, mock, test } from 'bun:test';
import { Effect } from 'effect';
import { eq } from 'drizzle-orm';
import { SqlClient } from 'effect/sql';
import {
  MAX_NOTIFY_ATTEMPTS,
  MESSAGE_RETENTION_MS,
  MESSAGES_ADMIN_URL,
  NOTIFY_WINDOW_MS,
  notificationOf,
  STALE_SENDING_MS,
  type NewMessage,
  type NotifyStatus,
} from '~/shared/messages';
import { CONTACT_INBOX } from '~/shared/site';
import { Database } from '~/server/db.server';
import { contactMessages } from '~/server/db/schema';
import type { OutgoingEmail } from '~/server/mailer.server';
import type { AdminSession } from '~/server/access.server';
import { Messages } from '~/server/messages.server';
import { testApp } from './support/database';

const SENDER = 'site@essorsystems.com';

function newMessage(overrides: Partial<NewMessage> = {}): NewMessage {
  return {
    id: crypto.randomUUID(),
    name: 'Camille Dupont',
    company: 'Transports Exemple',
    email: 'camille@example.com',
    phone: '+33612345678',
    message: 'Nous souhaitons simplifier notre planning.',
    variant: 'video',
    visitId: null,
    ...overrides,
  };
}

/** A fake Cloudflare email binding. */
const binding = (outcome: () => Promise<unknown> = async () => ({ messageId: 'm1' })) => ({
  send: mock((_email: OutgoingEmail) => outcome()),
});

function setup(options: { send?: ReturnType<typeof binding> | null } = {}) {
  const send = options.send === null ? undefined : (options.send ?? binding());
  const app = testApp({ binding: send, sender: SENDER });
  const row = (id: string) =>
    app.run(
      Effect.gen(function* () {
        const db = yield* Database;
        const [found] = yield* db.select().from(contactMessages).where(eq(contactMessages.id, id));
        return found;
      }),
    );
  const exec = (statement: string) =>
    app.run(SqlClient.SqlClient.use((sql) => sql.unsafe(statement)));
  const messages = <A, E>(
    use: (service: Messages['Service']) => Effect.Effect<A, E, AdminSession>,
  ) => app.run(Messages.use(use));
  return { send, row, exec, messages, run: app.run };
}

describe('team notifications', () => {
  test('waits in the database when email is not configured', async () => {
    const { row, messages } = setup({ send: null });
    const stored = newMessage();
    await messages((m) => m.save(stored));
    expect(await messages((m) => m.notify(stored.id))).toBe('unconfigured');
    expect(await row(stored.id)).toMatchObject({ notifyStatus: 'pending', notifyAttempts: 0 });
    expect((await messages((m) => m.list())).notifying).toBe(false);
  });

  test('emails the team inbox once, with the visitor as reply-to', async () => {
    const { send, row, messages } = setup();
    const stored = newMessage();
    await messages((m) => m.save(stored));
    expect(await messages((m) => m.notify(stored.id))).toBe('sent');
    expect(await messages((m) => m.notify(stored.id))).toBe('skipped');
    expect(send?.send).toHaveBeenCalledTimes(1);
    const email = send!.send.mock.calls[0]![0];
    expect(email).toMatchObject({
      from: { email: SENDER, name: 'Site Essor Systems' },
      to: CONTACT_INBOX,
      replyTo: stored.email,
      subject: 'Nouvelle demande de contact : Camille Dupont (Transports Exemple)',
    });
    expect(email.text).toContain(stored.message);
    expect(email.text).toContain('Téléphone : +33612345678');
    expect(email.text).toContain('Version de la page : A — Vidéo plein écran');
    expect(email.text).toContain(MESSAGES_ADMIN_URL);
    expect(await row(stored.id)).toMatchObject({
      notifyStatus: 'sent',
      notifyAttempts: 1,
      notifyError: null,
    });
  });

  test('keeps visitor text out of the email headers', async () => {
    const { send, messages } = setup();
    const stored = newMessage({ name: 'Camille\r\nBcc: victim@example.com', company: 'A\u0000B' });
    await messages((m) => m.save(stored));
    await messages((m) => m.notify(stored.id));
    const subject = send!.send.mock.calls[0]![0].subject;
    for (const character of ['\r', '\n', '\u0000']) expect(subject).not.toContain(character);
    expect(subject).toBe('Nouvelle demande de contact : Camille Bcc: victim@example.com (A B)');
  });

  test('records the binding error code and retries later', async () => {
    const failing = binding(() =>
      Promise.reject(Object.assign(new Error('limit'), { code: 'E_RATE_LIMIT_EXCEEDED' })),
    );
    const { row, messages } = setup({ send: failing });
    const stored = newMessage();
    await messages((m) => m.save(stored));
    expect(await messages((m) => m.notify(stored.id))).toBe('failed');
    expect(await row(stored.id)).toMatchObject({
      notifyStatus: 'failed',
      notifyError: 'E_RATE_LIMIT_EXCEEDED',
    });
    failing.send.mockImplementation(async () => ({ messageId: 'm2' }));
    expect(await messages((m) => m.notifyPending())).toEqual([{ id: stored.id, outcome: 'sent' }]);
    expect(await row(stored.id)).toMatchObject({ notifyStatus: 'sent', notifyAttempts: 2 });
  });

  test('never stores provider messages, only short error codes', async () => {
    const failing = binding(() =>
      Promise.reject(Object.assign(new Error('x'), { code: 'private diagnostic: camille' })),
    );
    const { row, messages } = setup({ send: failing });
    const stored = newMessage();
    await messages((m) => m.save(stored));
    await messages((m) => m.notify(stored.id));
    expect(await row(stored.id)).toMatchObject({ notifyError: 'SEND_FAILED' });
  });

  test('stops after the maximum number of attempts', async () => {
    const failing = binding(() => Promise.reject(new Error('down')));
    const { messages } = setup({ send: failing });
    const stored = newMessage();
    await messages((m) => m.save(stored));
    for (let attempt = 0; attempt < MAX_NOTIFY_ATTEMPTS; attempt++) {
      expect(await messages((m) => m.notify(stored.id))).toBe('failed');
    }
    expect(await messages((m) => m.notify(stored.id))).toBe('skipped');
    expect(await messages((m) => m.notifyPending())).toEqual([]);
    expect(failing.send).toHaveBeenCalledTimes(MAX_NOTIFY_ATTEMPTS);
  });

  test('retries an interrupted send only once it is stale', async () => {
    const { row, exec, messages } = setup();
    const stored = newMessage();
    await messages((m) => m.save(stored));
    await exec(
      `UPDATE contact_messages SET notify_status = 'sending', notify_attempts = 1,
        notify_updated_at = ${Date.now()} WHERE id = '${stored.id}'`,
    );
    expect(await messages((m) => m.notifyPending())).toEqual([]);
    await exec(
      `UPDATE contact_messages SET notify_updated_at = ${Date.now() - STALE_SENDING_MS - 1000}
        WHERE id = '${stored.id}'`,
    );
    expect(await messages((m) => m.notifyPending())).toEqual([{ id: stored.id, outcome: 'sent' }]);
    expect(await row(stored.id)).toMatchObject({ notifyStatus: 'sent', notifyAttempts: 2 });
  });

  test('a send that outlived its claim does not overwrite the attempt that replaced it', async () => {
    const stored = newMessage();
    let takeOver: () => Promise<unknown> = async () => {};
    const { row, exec, messages } = setup({
      send: binding(async () => {
        await takeOver();
        return { messageId: 'm1' };
      }),
    });
    takeOver = () =>
      exec(`UPDATE contact_messages SET notify_attempts = 2 WHERE id = '${stored.id}'`);
    await messages((m) => m.save(stored));
    expect(await messages((m) => m.notify(stored.id))).toBe('sent');
    expect(await row(stored.id)).toMatchObject({ notifyStatus: 'sending', notifyAttempts: 2 });
  });

  test('does not notify about old messages', async () => {
    const { send, exec, messages } = setup();
    const stored = newMessage();
    await messages((m) => m.save(stored));
    await exec(
      `UPDATE contact_messages SET created_at = ${Date.now() - NOTIFY_WINDOW_MS - 1000}
        WHERE id = '${stored.id}'`,
    );
    expect(await messages((m) => m.notifyPending())).toEqual([]);
    expect(send?.send).not.toHaveBeenCalled();
  });
});

describe('message inbox', () => {
  test('stores a message once per submission ID', async () => {
    const { messages } = setup();
    const stored = newMessage();
    expect(await messages((m) => m.save(stored))).toBe('stored');
    expect(await messages((m) => m.save(stored))).toBe('duplicate');
    expect((await messages((m) => m.list())).total).toBe(1);
  });

  test('lists the newest messages first, with the total', async () => {
    const { exec, messages } = setup();
    const older = newMessage({ name: 'Ancien' });
    const newer = newMessage({ name: 'Récent' });
    await messages((m) => m.save(older));
    await messages((m) => m.save(newer));
    await exec(
      `UPDATE contact_messages SET created_at = created_at - 60000 WHERE id = '${older.id}'`,
    );
    const { messages: listed, total } = await messages((m) => m.list({ limit: 1 }));
    expect(total).toBe(2);
    expect(listed.map((stored) => stored.name)).toEqual(['Récent']);
  });

  test('deletes messages past the retention period', async () => {
    const { row, exec, messages } = setup();
    const expired = newMessage();
    const kept = newMessage();
    await messages((m) => m.save(expired));
    await messages((m) => m.save(kept));
    await exec(
      `UPDATE contact_messages SET created_at = ${Date.now() - MESSAGE_RETENTION_MS - 1000}
        WHERE id = '${expired.id}'`,
    );
    await messages((m) => m.purgeExpired);
    expect(await row(expired.id)).toBeUndefined();
    expect(await row(kept.id)).toBeDefined();
  });
});

describe('notification lifecycle', () => {
  const columns = (
    notifyStatus: NotifyStatus,
    notifyAttempts: number,
    notifyError: string | null,
  ) => ({
    notifyStatus,
    notifyAttempts,
    notifyError,
  });

  test('reads each stored status as one state with only the facts that state has', () => {
    expect(notificationOf(columns('pending', 0, null))).toEqual({ status: 'pending' });
    expect(notificationOf(columns('sending', 1, null))).toEqual({ status: 'sending' });
    expect(notificationOf(columns('sent', 1, null))).toEqual({ status: 'sent' });
    expect(notificationOf(columns('failed', 1, 'E_RATE_LIMIT'))).toEqual({
      status: 'retrying',
      error: 'E_RATE_LIMIT',
    });
    expect(notificationOf(columns('failed', MAX_NOTIFY_ATTEMPTS, 'TIMEOUT'))).toEqual({
      status: 'abandoned',
      error: 'TIMEOUT',
    });
  });

  test('a failure always has an error, even for a row written without one', () => {
    expect(notificationOf(columns('failed', 1, null))).toEqual({
      status: 'retrying',
      error: 'erreur',
    });
  });

  test('the inbox lists the state of each message', async () => {
    const failing = binding(() => Promise.reject(new Error('down')));
    const { messages } = setup({ send: failing });
    const stored = newMessage();
    await messages((m) => m.save(stored));
    expect((await messages((m) => m.list())).messages[0]?.notification).toEqual({
      status: 'pending',
    });
    await messages((m) => m.notify(stored.id));
    expect((await messages((m) => m.list())).messages[0]?.notification).toEqual({
      status: 'retrying',
      error: 'SEND_FAILED',
    });
  });
});
