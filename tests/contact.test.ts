import { describe, expect, mock, test } from 'bun:test';
import { SqlClient } from 'effect/sql';
import {
  CONTACT_ERRORS,
  CONTACT_FAILURES,
  emptyContactFields,
  outcomeOfRedirect,
  parseContactRedirect,
  readContactPost,
  redirectOf,
  type ContactOutcome,
} from '~/shared/contact';
import type { Variant } from '~/shared/experiment';
import { submitContact } from '~/server/contact.server';
import { Database } from '~/server/db.server';
import { contactMessages, events } from '~/server/db/schema';
import { testApp } from './support/database';

const valid = {
  ...emptyContactFields(),
  name: 'Camille Dupont',
  company: 'Transports Exemple',
  email: 'camille@example.com',
  phone: '+33 6 12 34 56 78',
  message: 'Nous souhaitons simplifier notre planning.',
};

/** A form post as the browser sends it: URL-encoded fields, read the same way as form data. */
const post = (fields: Record<string, string> = valid) =>
  readContactPost(new URLSearchParams(fields));

/** Each test gets its own database and fake mailer, so nothing leaks between tests. */
function setup({ mail = true }: { mail?: boolean } = {}) {
  const send = mock(async () => ({ messageId: 'm1' }));
  const app = testApp({ binding: mail ? { send } : undefined });
  return {
    send,
    settle: app.settle,
    submit: (fields: Record<string, string> = valid, variant: Variant = 'video') =>
      app.run(submitContact({ post: post(fields), variant, visitorId: null })),
    messages: () =>
      app.run(
        Database.use((db) => db.select().from(contactMessages).orderBy(contactMessages.createdAt)),
      ),
    events: () => app.run(Database.use((db) => db.select().from(events))),
    run: app.run,
  };
}

describe('contact submissions', () => {
  test('stores the message with the normalized phone, variant, and visit', async () => {
    const { submit, messages } = setup({ mail: false });
    const visitId = crypto.randomUUID();
    expect(await submit({ ...valid, visitId }, 'offer')).toEqual({ kind: 'success' });
    expect(await messages()).toEqual([
      expect.objectContaining({
        id: valid.submissionId,
        name: valid.name,
        company: valid.company,
        email: valid.email,
        phone: '+33612345678',
        message: valid.message,
        variant: 'offer',
        visitId,
        notifyStatus: 'pending',
        notifyAttempts: 0,
      }),
    ]);
  });

  test('notifies the team after the response, once per submission', async () => {
    const { submit, settle, send, messages } = setup();
    await submit();
    await submit();
    const other = await submit({ ...valid, submissionId: crypto.randomUUID() });
    expect(other).toEqual({ kind: 'success' });
    await settle();
    expect(send).toHaveBeenCalledTimes(2);
    expect(await messages()).toHaveLength(2);
    expect((await messages()).every((message) => message.notifyStatus === 'sent')).toBe(true);
  });

  test('logs the outcome for the A/B test when the visit is known', async () => {
    const { submit, events } = setup();
    const visitId = crypto.randomUUID();
    await submit({ ...valid, visitId });
    await submit({ ...valid, email: 'invalid', submissionId: crypto.randomUUID(), visitId });
    const logged = await events();
    expect(logged.map((event) => [event.type, event.target])).toEqual([
      ['form_submitted', null],
      ['form_error', '400'],
    ]);
    expect(logged.every((event) => event.visitId === visitId)).toBe(true);
  });

  test('logs nothing for a visit ID that is not a UUID, and does not store it', async () => {
    const { submit, messages, events } = setup();
    await submit({ ...valid, visitId: 'not-a-visit' });
    expect((await messages())[0]?.visitId).toBeNull();
    expect(await events()).toHaveLength(0);
  });

  test('rejects invalid email addresses without storing', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, email: 'invalid' })).toEqual(CONTACT_ERRORS.invalid);
    expect(await messages()).toHaveLength(0);
  });

  test('accepts local phone numbers and stores them in international format', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, phone: '  06 12 34 56 78  ' })).toEqual({ kind: 'success' });
    expect((await messages())[0]?.phone).toBe('+33612345678');
  });

  test('defaults the phone country to France', () => {
    expect(emptyContactFields().phoneCountry).toBe('FR');
  });

  test('normalizes national numbers using the selected country', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, phoneCountry: 'GB', phone: '020 7946 0018' })).toEqual({
      kind: 'success',
    });
    expect((await messages())[0]?.phone).toBe('+442079460018');
  });

  test('accepts an international number even when its prefix differs from the selected country', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, phoneCountry: 'FR', phone: '+44 20 7946 0018' })).toEqual({
      kind: 'success',
    });
    expect((await messages())[0]?.phone).toBe('+442079460018');
  });

  test('rejects missing or unsupported phone countries without storing', async () => {
    const { submit, messages } = setup();
    for (const phoneCountry of ['', 'ZZ', 'France', '+33']) {
      expect(await submit({ ...valid, phoneCountry })).toEqual(CONTACT_ERRORS.invalid);
    }
    expect(await messages()).toHaveLength(0);
  });

  test('rejects missing and invalid callback numbers without storing', async () => {
    const { submit, messages } = setup();
    for (const phone of ['', '123', 'appelez-moi', '1234567890123456', '06\r\n12 34 56 78']) {
      expect(await submit({ ...valid, phone })).toEqual(CONTACT_ERRORS.invalid);
    }
    expect(await messages()).toHaveLength(0);
  });

  test('rejects the honeypot without storing', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, website: 'spam' })).toEqual(CONTACT_ERRORS.invalid);
    expect(await messages()).toHaveLength(0);
  });

  test('rejects oversized messages and invalid submission identifiers', async () => {
    const { submit, messages } = setup();
    expect(await submit({ ...valid, message: 'a'.repeat(5001) })).toEqual(CONTACT_ERRORS.invalid);
    expect(await submit({ ...valid, submissionId: 'bad\r\nheader' })).toEqual(
      CONTACT_ERRORS.invalid,
    );
    expect(await messages()).toHaveLength(0);
  });

  test('does not claim success when the message cannot be stored', async () => {
    const { submit, run } = setup();
    await run(SqlClient.SqlClient.use((sql) => sql`DROP TABLE contact_messages`));
    expect(await submit()).toEqual(CONTACT_ERRORS.unavailable);
  });
});

describe('redirect after a post without JavaScript', () => {
  const outcomes: ContactOutcome[] = [{ kind: 'success' }, ...Object.values(CONTACT_ERRORS)];

  test('every outcome survives the round trip through the address', () => {
    for (const outcome of outcomes) {
      expect(outcomeOfRedirect(parseContactRedirect(redirectOf(outcome))!)).toEqual(outcome);
    }
  });

  test('keeps the values the site has always redirected with', () => {
    expect(redirectOf({ kind: 'success' })).toBe('sent');
    expect(redirectOf(CONTACT_ERRORS.invalid)).toBe('invalid');
    expect(redirectOf(CONTACT_ERRORS.unavailable)).toBe('unavailable');
  });

  test('ignores anything else, including names that exist on every object', () => {
    for (const value of [
      '',
      'success',
      'toString',
      '__proto__',
      'constructor',
      7,
      null,
      undefined,
    ]) {
      expect(parseContactRedirect(value)).toBeUndefined();
    }
  });

  test('keeps the HTTP statuses recorded in the A/B log', () => {
    expect(CONTACT_FAILURES.invalid.status).toBe(400);
    expect(CONTACT_FAILURES.unavailable.status).toBe(503);
  });
});
