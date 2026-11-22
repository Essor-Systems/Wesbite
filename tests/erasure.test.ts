import { describe, expect, test } from 'bun:test';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import { recordServerEvent } from '../src/lib/analytics';
import {
  erasePersonData,
  findPersonData,
  loadErasures,
  parsePersonQuery,
  type PersonQuery,
} from '../src/lib/erasure';
import { saveMessage, type NewMessage } from '../src/lib/messages';
import { runWith, testDatabase } from './support/database';

function setup() {
  const database = testDatabase();
  const run = <A, E>(program: Effect.Effect<A, E, SqlClient>) => runWith(database, program);
  const count = (table: string) =>
    run(
      Effect.gen(function* () {
        const sql = yield* SqlClient;
        const [row] = yield* sql.unsafe<{ count: number }>(
          `SELECT COUNT(*) AS count FROM ${table}`,
        );
        return row?.count ?? 0;
      }),
    );
  const message = async (overrides: Partial<NewMessage> = {}) => {
    const stored: NewMessage = {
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
    await run(saveMessage(stored));
    return stored;
  };
  const visit = (visitId: string, visitorId: string | null, events = 1) =>
    run(
      Effect.forEach(
        Array.from({ length: events }),
        () => recordServerEvent({ visitId, visitorId, variant: 'video', type: 'form_error' }),
        { discard: true },
      ),
    );
  return { run, count, message, visit };
}

const query = (input: string) => parsePersonQuery(input) as PersonQuery;

describe('erasure queries', () => {
  test('reads email addresses, phone numbers and identifiers', () => {
    expect(parsePersonQuery('  Camille@Example.com ')).toEqual({
      kind: 'email',
      email: 'camille@example.com',
    });
    expect(parsePersonQuery('06 12 34 56 78')).toEqual({ kind: 'phone', phone: '+33612345678' });
    expect(parsePersonQuery('+44 20 7946 0958')).toEqual({ kind: 'phone', phone: '+442079460958' });
    const id = crypto.randomUUID();
    expect(parsePersonQuery(id.toUpperCase())).toEqual({ kind: 'id', id });
  });

  test('rejects anything else', () => {
    for (const input of ['', '   ', 'camille', '12', 'a'.repeat(300) + '@example.com', null]) {
      expect(parsePersonQuery(input)).toBeUndefined();
    }
  });
});

describe('erasure', () => {
  test('finds every message from an address, whatever its case, and the linked browsing', async () => {
    const { run, message, visit } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    const laterVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    await message({ email: 'CAMILLE@example.com' });
    await message({ email: 'jean@example.com' });
    await visit(formVisit, browser, 3);
    await visit(laterVisit, browser, 2);
    await visit(crypto.randomUUID(), crypto.randomUUID(), 4);
    const found = await run(findPersonData(query('camille@example.com')));
    expect(found.messages).toHaveLength(2);
    expect(found.browsers).toBe(1);
    expect(found.events).toBe(5);
  });

  test('deletes the person’s data and nobody else’s, and logs it without their details', async () => {
    const { run, count, message, visit } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    const other = await message({ email: 'jean@example.com', phone: '+33698765432' });
    await visit(formVisit, browser, 3);
    await visit(crypto.randomUUID(), browser, 2);
    await visit(crypto.randomUUID(), crypto.randomUUID(), 4);

    const erasure = await run(
      erasePersonData(query('camille@example.com'), 'team@essorsystems.com'),
    );
    expect(erasure).toMatchObject({ messages_deleted: 1, events_deleted: 5 });
    expect(await count('contact_messages')).toBe(1);
    expect(await count('events')).toBe(4);
    expect((await run(findPersonData(query(other.email)))).messages).toHaveLength(1);

    const [logged] = await run(loadErasures());
    expect(logged).toMatchObject({ admin: 'team@essorsystems.com', messages_deleted: 1 });
    expect(JSON.stringify(logged)).not.toContain('camille');

    const again = await run(erasePersonData(query('camille@example.com'), 'team@essorsystems.com'));
    expect(again).toMatchObject({ messages_deleted: 0, events_deleted: 0 });
  });

  test('finds data by phone number', async () => {
    const { run, message } = setup();
    await message();
    expect((await run(findPersonData(query('06 12 34 56 78')))).messages).toHaveLength(1);
  });

  test('erases a browser’s measurement and the messages sent from it', async () => {
    const { run, count, message, visit } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    await message({ email: 'jean@example.com' });
    await visit(formVisit, browser, 2);
    await visit(crypto.randomUUID(), browser);
    await visit(crypto.randomUUID(), null);
    const erasure = await run(erasePersonData(query(browser), 'team@essorsystems.com'));
    expect(erasure).toMatchObject({ messages_deleted: 1, events_deleted: 3 });
    expect(await count('contact_messages')).toBe(1);
    expect(await count('events')).toBe(1);
  });

  test('erases one visit, with the rest of its browser’s measurement', async () => {
    const { run, count, visit } = setup();
    const browser = crypto.randomUUID();
    const target = crypto.randomUUID();
    await visit(target, browser);
    await visit(crypto.randomUUID(), browser);
    await visit(crypto.randomUUID(), crypto.randomUUID());
    expect(await run(erasePersonData(query(target), 'team@essorsystems.com'))).toMatchObject({
      events_deleted: 2,
    });
    expect(await count('events')).toBe(1);
  });

  test('erases a single message by its identifier', async () => {
    const { run, count, message } = setup();
    const stored = await message();
    await message();
    expect(await run(erasePersonData(query(stored.id), 'team@essorsystems.com'))).toMatchObject({
      messages_deleted: 1,
    });
    expect(await count('contact_messages')).toBe(1);
  });
});
