import { describe, expect, mock, test } from 'bun:test';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import {
  CONTACT_INBOX,
  loadMessages,
  MAX_NOTIFY_ATTEMPTS,
  MESSAGE_RETENTION_MS,
  MESSAGES_ADMIN_URL,
  notifyMessage,
  notifyPendingMessages,
  NOTIFY_WINDOW_MS,
  purgeExpiredMessages,
  saveMessage,
  STALE_SENDING_MS,
  type Mailer,
  type NewMessage,
} from '../src/lib/messages';
import { runWith, testDatabase } from './support/database';

const FROM = 'site@essorsystems.com';

function message(overrides: Partial<NewMessage> = {}): NewMessage {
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

function mailer(outcome: () => Promise<{ messageId: string }> = async () => ({ messageId: 'm1' })) {
  const send = mock<Mailer['send']>(outcome);
  return { send } satisfies Mailer;
}

function setup() {
  const database = testDatabase();
  const run = <A, E>(program: Effect.Effect<A, E, SqlClient>) => runWith(database, program);
  const row = (id: string) =>
    run(
      Effect.gen(function* () {
        const sql = yield* SqlClient;
        const [found] = yield* sql<Record<string, unknown>>`
          SELECT * FROM contact_messages WHERE id = ${id}`;
        return found;
      }),
    );
  const exec = (statement: string) =>
    run(
      Effect.gen(function* () {
        const sql = yield* SqlClient;
        yield* sql.unsafe(statement);
      }),
    );
  return { run, row, exec };
}

describe('team notifications', () => {
  test('waits in the database when email is not configured', async () => {
    const { run, row } = setup();
    const stored = message();
    await run(saveMessage(stored));
    expect(await run(notifyMessage(stored.id, { mailer: undefined, from: FROM }))).toBe(
      'unconfigured',
    );
    expect(await run(notifyMessage(stored.id, { mailer: mailer(), from: undefined }))).toBe(
      'unconfigured',
    );
    expect(await row(stored.id)).toMatchObject({ notify_status: 'pending', notify_attempts: 0 });
  });

  test('emails the team inbox once, with the visitor as reply-to', async () => {
    const { run, row } = setup();
    const stored = message();
    await run(saveMessage(stored));
    const team = mailer();
    expect(await run(notifyMessage(stored.id, { mailer: team, from: FROM }))).toBe('sent');
    expect(await run(notifyMessage(stored.id, { mailer: team, from: FROM }))).toBe('skipped');
    expect(team.send).toHaveBeenCalledTimes(1);
    const email = team.send.mock.calls[0]![0];
    expect(email).toMatchObject({
      from: { email: FROM, name: 'Site Essor Systems' },
      to: CONTACT_INBOX,
      replyTo: stored.email,
      subject: 'Nouvelle demande de contact : Camille Dupont (Transports Exemple)',
    });
    expect(email.text).toContain(stored.message);
    expect(email.text).toContain('Téléphone : +33612345678');
    expect(email.text).toContain('Version de la page : A — Vidéo plein écran');
    expect(email.text).toContain(MESSAGES_ADMIN_URL);
    expect(await row(stored.id)).toMatchObject({
      notify_status: 'sent',
      notify_attempts: 1,
      notify_error: null,
    });
  });

  test('keeps visitor text out of the email headers', async () => {
    const { run } = setup();
    const stored = message({ name: 'Camille\r\nBcc: victim@example.com', company: 'A\u0000B' });
    await run(saveMessage(stored));
    const team = mailer();
    await run(notifyMessage(stored.id, { mailer: team, from: FROM }));
    const subject = team.send.mock.calls[0]![0].subject;
    for (const character of ['\r', '\n', '\u0000']) expect(subject).not.toContain(character);
    expect(subject).toBe('Nouvelle demande de contact : Camille Bcc: victim@example.com (A B)');
  });

  test('records the binding error code and retries later', async () => {
    const { run, row } = setup();
    const stored = message();
    await run(saveMessage(stored));
    const failing = mailer(() =>
      Promise.reject(Object.assign(new Error('limit'), { code: 'E_RATE_LIMIT_EXCEEDED' })),
    );
    expect(await run(notifyMessage(stored.id, { mailer: failing, from: FROM }))).toBe('failed');
    expect(await row(stored.id)).toMatchObject({
      notify_status: 'failed',
      notify_error: 'E_RATE_LIMIT_EXCEEDED',
    });
    const working = mailer();
    expect(await run(notifyPendingMessages({ mailer: working, from: FROM }))).toEqual([
      { id: stored.id, status: 'sent' },
    ]);
    expect(await row(stored.id)).toMatchObject({ notify_status: 'sent', notify_attempts: 2 });
  });

  test('never stores provider messages, only short error codes', async () => {
    const { run, row } = setup();
    const stored = message();
    await run(saveMessage(stored));
    const failing = mailer(() =>
      Promise.reject(Object.assign(new Error('x'), { code: 'private diagnostic: camille' })),
    );
    await run(notifyMessage(stored.id, { mailer: failing, from: FROM }));
    expect(await row(stored.id)).toMatchObject({ notify_error: 'SEND_FAILED' });
  });

  test('stops after the maximum number of attempts', async () => {
    const { run } = setup();
    const stored = message();
    await run(saveMessage(stored));
    const failing = mailer(() => Promise.reject(new Error('down')));
    for (let attempt = 0; attempt < MAX_NOTIFY_ATTEMPTS; attempt++) {
      expect(await run(notifyMessage(stored.id, { mailer: failing, from: FROM }))).toBe('failed');
    }
    expect(await run(notifyMessage(stored.id, { mailer: failing, from: FROM }))).toBe('skipped');
    expect(await run(notifyPendingMessages({ mailer: failing, from: FROM }))).toEqual([]);
    expect(failing.send).toHaveBeenCalledTimes(MAX_NOTIFY_ATTEMPTS);
  });

  test('retries an interrupted send only once it is stale', async () => {
    const { run, row, exec } = setup();
    const stored = message();
    await run(saveMessage(stored));
    await exec(
      `UPDATE contact_messages SET notify_status = 'sending', notify_attempts = 1,
        notify_updated_at = ${Date.now()} WHERE id = '${stored.id}'`,
    );
    const team = mailer();
    expect(await run(notifyPendingMessages({ mailer: team, from: FROM }))).toEqual([]);
    await exec(
      `UPDATE contact_messages SET notify_updated_at = ${Date.now() - STALE_SENDING_MS - 1000}
        WHERE id = '${stored.id}'`,
    );
    expect(await run(notifyPendingMessages({ mailer: team, from: FROM }))).toEqual([
      { id: stored.id, status: 'sent' },
    ]);
    expect(await row(stored.id)).toMatchObject({ notify_status: 'sent', notify_attempts: 2 });
  });

  test('does not notify about old messages', async () => {
    const { run, exec } = setup();
    const stored = message();
    await run(saveMessage(stored));
    await exec(
      `UPDATE contact_messages SET created_at = ${Date.now() - NOTIFY_WINDOW_MS - 1000}
        WHERE id = '${stored.id}'`,
    );
    const team = mailer();
    expect(await run(notifyPendingMessages({ mailer: team, from: FROM }))).toEqual([]);
    expect(team.send).not.toHaveBeenCalled();
  });
});

describe('message inbox', () => {
  test('lists the newest messages first, with the total', async () => {
    const { run, exec } = setup();
    const older = message({ name: 'Ancien' });
    const newer = message({ name: 'Récent' });
    await run(saveMessage(older));
    await run(saveMessage(newer));
    await exec(
      `UPDATE contact_messages SET created_at = created_at - 60000 WHERE id = '${older.id}'`,
    );
    const { messages, total } = await run(loadMessages({ limit: 1 }));
    expect(total).toBe(2);
    expect(messages.map((stored) => stored.name)).toEqual(['Récent']);
  });

  test('deletes messages past the retention period', async () => {
    const { run, row, exec } = setup();
    const expired = message();
    const kept = message();
    await run(saveMessage(expired));
    await run(saveMessage(kept));
    await exec(
      `UPDATE contact_messages SET created_at = ${Date.now() - MESSAGE_RETENTION_MS - 1000}
        WHERE id = '${expired.id}'`,
    );
    await run(purgeExpiredMessages());
    expect(await row(expired.id)).toBeUndefined();
    expect(await row(kept.id)).toBeDefined();
  });
});
