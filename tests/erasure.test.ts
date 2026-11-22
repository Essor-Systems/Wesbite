import { describe, expect, test } from 'bun:test';
import { Effect } from 'effect';
import type { NewMessage } from '~/shared/messages';
import { Analytics } from '~/server/analytics.server';
import { Erasures, parsePersonQuery, type PersonQuery } from '~/server/erasure.server';
import { Messages } from '~/server/messages.server';
import { countRows, testApp } from './support/database';

function setup() {
  const app = testApp();
  const { run } = app;
  const count = (table: string) => run(countRows(table));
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
    await run(Messages.use((messages) => messages.save(stored)));
    return stored;
  };
  const visit = (visitId: string, visitorId: string | null, events = 1) =>
    run(
      Analytics.use((analytics) =>
        Effect.forEach(
          Array.from({ length: events }),
          () =>
            analytics.recordServerEvent({
              visitId,
              visitorId,
              variant: 'video',
              type: 'form_error',
            }),
          { discard: true },
        ),
      ),
    );
  const erasures = <A, E>(use: (service: Erasures['Service']) => Effect.Effect<A, E>) =>
    run(Erasures.use(use));
  return { count, message, visit, erasures };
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
    const { message, visit, erasures } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    const laterVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    await message({ email: 'CAMILLE@example.com' });
    await message({ email: 'jean@example.com' });
    await visit(formVisit, browser, 3);
    await visit(laterVisit, browser, 2);
    await visit(crypto.randomUUID(), crypto.randomUUID(), 4);
    const found = await erasures((e) => e.find(query('camille@example.com')));
    expect(found.messages).toHaveLength(2);
    expect(found.browsers).toBe(1);
    expect(found.events).toBe(5);
  });

  test('deletes the person’s data and nobody else’s, and logs it without their details', async () => {
    const { count, message, visit, erasures } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    const other = await message({ email: 'jean@example.com', phone: '+33698765432' });
    await visit(formVisit, browser, 3);
    await visit(crypto.randomUUID(), browser, 2);
    await visit(crypto.randomUUID(), crypto.randomUUID(), 4);

    const erasure = await erasures((e) =>
      e.erase(query('camille@example.com'), 'team@essorsystems.com'),
    );
    expect(erasure).toMatchObject({ messagesDeleted: 1, eventsDeleted: 5 });
    expect(await count('contact_messages')).toBe(1);
    expect(await count('events')).toBe(4);
    expect((await erasures((e) => e.find(query(other.email)))).messages).toHaveLength(1);

    const [logged] = await erasures((e) => e.history());
    expect(logged).toMatchObject({ admin: 'team@essorsystems.com', messagesDeleted: 1 });
    expect(JSON.stringify(logged)).not.toContain('camille');
    expect(logged).toEqual(erasure);

    const again = await erasures((e) =>
      e.erase(query('camille@example.com'), 'team@essorsystems.com'),
    );
    expect(again).toMatchObject({ messagesDeleted: 0, eventsDeleted: 0 });
  });

  test('finds data by phone number', async () => {
    const { message, erasures } = setup();
    await message();
    expect((await erasures((e) => e.find(query('06 12 34 56 78')))).messages).toHaveLength(1);
  });

  test('erases a browser’s measurement and the messages sent from it', async () => {
    const { count, message, visit, erasures } = setup();
    const browser = crypto.randomUUID();
    const formVisit = crypto.randomUUID();
    await message({ visitId: formVisit });
    await message({ email: 'jean@example.com' });
    await visit(formVisit, browser, 2);
    await visit(crypto.randomUUID(), browser);
    await visit(crypto.randomUUID(), null);
    const erasure = await erasures((e) => e.erase(query(browser), 'team@essorsystems.com'));
    expect(erasure).toMatchObject({ messagesDeleted: 1, eventsDeleted: 3 });
    expect(await count('contact_messages')).toBe(1);
    expect(await count('events')).toBe(1);
  });

  test('erases one visit, with the rest of its browser’s measurement', async () => {
    const { count, visit, erasures } = setup();
    const browser = crypto.randomUUID();
    const target = crypto.randomUUID();
    await visit(target, browser);
    await visit(crypto.randomUUID(), browser);
    await visit(crypto.randomUUID(), crypto.randomUUID());
    expect(await erasures((e) => e.erase(query(target), 'team@essorsystems.com'))).toMatchObject({
      eventsDeleted: 2,
    });
    expect(await count('events')).toBe(1);
  });

  test('erases a single message by its identifier', async () => {
    const { count, message, erasures } = setup();
    const stored = await message();
    await message();
    expect(await erasures((e) => e.erase(query(stored.id), 'team@essorsystems.com'))).toMatchObject(
      {
        messagesDeleted: 1,
      },
    );
    expect(await count('contact_messages')).toBe(1);
  });
});
