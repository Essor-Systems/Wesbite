import { describe, expect, spyOn, test } from 'bun:test';
import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import { emptyContactFields, submitContact } from '../src/lib/contact';
import type { Variant } from '../src/lib/experiment';
import { runWith, testDatabase } from './support/database';

const valid = {
  ...emptyContactFields(),
  name: 'Camille Dupont',
  company: 'Transports Exemple',
  email: 'camille@example.com',
  phone: '+33 6 12 34 56 78',
  message: 'Nous souhaitons simplifier notre planning.',
};
function request(fields: Record<string, string> = valid, origin = 'https://essorsystems.com') {
  return new Request('https://essorsystems.com/', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  });
}

const storedRows = Effect.gen(function* () {
  const sql = yield* SqlClient;
  return yield* sql<Record<string, unknown>>`SELECT * FROM contact_messages ORDER BY created_at`;
});

/** Each test gets its own database, so stored rows never leak between tests. */
function setup() {
  const database = testDatabase();
  return {
    submit: (req: Request, options: { publicOrigin?: string; variant?: Variant | null } = {}) =>
      runWith(database, submitContact({ request: req, ...options })),
    rows: () => runWith(database, storedRows),
  };
}

describe('contact submissions', () => {
  test('stores the message with the normalized phone, variant, and visit', async () => {
    const { submit, rows } = setup();
    const visitId = crypto.randomUUID();
    const result = await submit(request({ ...valid, visitId }), { variant: 'offer' });
    expect(result.state).toEqual({ kind: 'success' });
    expect(result.messageId).toBe(valid.submissionId);
    expect(await rows()).toEqual([
      expect.objectContaining({
        id: valid.submissionId,
        name: valid.name,
        company: valid.company,
        email: valid.email,
        phone: '+33612345678',
        message: valid.message,
        variant: 'offer',
        visit_id: visitId,
        notify_status: 'pending',
        notify_attempts: 0,
      }),
    ]);
  });
  test('accepts the configured public HTTPS origin behind a proxy', async () => {
    const { submit } = setup();
    const proxiedRequest = new Request('http://essorsystems.com/', {
      method: 'POST',
      headers: {
        origin: 'https://essorsystems.com',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(valid),
    });
    const result = await submit(proxiedRequest, { publicOrigin: 'https://essorsystems.com' });
    expect(result.state).toEqual({ kind: 'success' });
  });
  test('stores a resubmitted form once and only asks to notify the first time', async () => {
    const { submit, rows } = setup();
    const first = await submit(request());
    const again = await submit(request());
    expect(first.messageId).toBe(valid.submissionId);
    expect(again.state).toEqual({ kind: 'success' });
    expect(again.messageId).toBeNull();
    const other = await submit(request({ ...valid, submissionId: crypto.randomUUID() }));
    expect(other.messageId).not.toBeNull();
    expect(await rows()).toHaveLength(2);
  });
  test('ignores a visit ID that is not a UUID', async () => {
    const { submit, rows } = setup();
    await submit(request({ ...valid, visitId: 'not-a-visit' }));
    expect((await rows())[0]?.['visit_id']).toBeNull();
  });
  test('rejects invalid email addresses and preserves the message', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, email: 'invalid' }));
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(result.fields.message).toBe(valid.message);
    expect(await rows()).toHaveLength(0);
  });
  test('accepts local phone numbers and stores them in international format', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, phone: '  06 12 34 56 78  ' }));
    expect(result.state).toEqual({ kind: 'success' });
    expect(result.fields.phone).toBe('06 12 34 56 78');
    expect((await rows())[0]?.['phone']).toBe('+33612345678');
  });
  test('defaults the phone country to France', () => {
    expect(emptyContactFields().phoneCountry).toBe('FR');
  });
  test('normalizes national numbers using the selected country', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, phoneCountry: 'GB', phone: '020 7946 0018' }));
    expect(result.state).toEqual({ kind: 'success' });
    expect(result.fields.phoneCountry).toBe('GB');
    expect(result.fields.phone).toBe('020 7946 0018');
    expect((await rows())[0]?.['phone']).toBe('+442079460018');
  });
  test('accepts an international number even when its prefix differs from the selected country', async () => {
    const { submit, rows } = setup();
    const result = await submit(
      request({ ...valid, phoneCountry: 'FR', phone: '+44 20 7946 0018' }),
    );
    expect(result.state).toEqual({ kind: 'success' });
    expect((await rows())[0]?.['phone']).toBe('+442079460018');
  });
  test('rejects missing or unsupported phone countries without storing', async () => {
    const { submit, rows } = setup();
    for (const phoneCountry of ['', 'ZZ', 'France', '+33']) {
      const result = await submit(request({ ...valid, phoneCountry }));
      expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    }
    expect(await rows()).toHaveLength(0);
  });
  test('rejects missing and invalid callback numbers without storing', async () => {
    const { submit, rows } = setup();
    for (const phone of ['', '123', 'appelez-moi', '1234567890123456', '06\r\n12 34 56 78']) {
      const result = await submit(request({ ...valid, phone }));
      expect(result.state).toMatchObject({ kind: 'error', status: 400 });
      expect(result.fields.phone).toBe(phone.trim());
    }
    expect(await rows()).toHaveLength(0);
  });
  test('rejects cross-origin submissions', async () => {
    const { submit, rows } = setup();
    const result = await submit(request(valid, 'https://other.example'), {
      publicOrigin: 'https://essorsystems.com',
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(await rows()).toHaveLength(0);
  });
  test('rejects the honeypot without storing', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, website: 'spam' }));
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(await rows()).toHaveLength(0);
  });
  test('rejects oversized request bodies', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, message: 'a'.repeat(25_000) }));
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(await rows()).toHaveLength(0);
  });
  test('rejects invalid submission identifiers', async () => {
    const { submit, rows } = setup();
    const result = await submit(request({ ...valid, submissionId: 'bad\r\nheader' }));
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(await rows()).toHaveLength(0);
  });
  test('does not claim success when the message cannot be stored', async () => {
    const database = testDatabase();
    await runWith(
      database,
      Effect.gen(function* () {
        const sql = yield* SqlClient;
        yield* sql`DROP TABLE contact_messages`;
      }),
    );
    const quiet = spyOn(console, 'error').mockImplementation(() => {});
    const result = await runWith(database, submitContact({ request: request() }));
    quiet.mockRestore();
    expect(result.state).toMatchObject({ kind: 'error', status: 503 });
    expect(result.fields).toEqual(valid);
    expect(result.messageId).toBeNull();
  });
});
