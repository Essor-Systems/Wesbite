import { Clock, Effect, Schema } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import * as SqlSchema from 'effect/sql/SqlSchema';
import parsePhoneNumber from 'libphonenumber-js/max';
import { isUuid } from './experiment';

/**
 * Who an erasure request is about: the email address or phone number they wrote from, or an
 * identifier from the dashboard (a message, a visit, or a browser).
 */
export type PersonQuery =
  | { kind: 'email'; email: string }
  | { kind: 'phone'; phone: string }
  | { kind: 'id'; id: string };

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const PHONE = /^\+?[0-9 .()-]{6,40}$/;

export function parsePersonQuery(input: string | null | undefined): PersonQuery | undefined {
  const value = input?.trim() ?? '';
  if (value.length === 0 || value.length > 254) return undefined;
  const lower = value.toLowerCase();
  if (isUuid(lower)) return { kind: 'id', id: lower };
  if (EMAIL.test(value)) return { kind: 'email', email: lower };
  if (PHONE.test(value)) {
    // Stored numbers are in E.164 form; a number without a country code is read as French.
    const phone = parsePhoneNumber(value, 'FR');
    if (phone?.isValid()) return { kind: 'phone', phone: phone.number };
  }
  return undefined;
}

const FoundMessage = Schema.Struct({
  id: Schema.String,
  created_at: Schema.Number,
  name: Schema.String,
  company: Schema.String,
  email: Schema.String,
  phone: Schema.String,
  visit_id: Schema.NullOr(Schema.String),
});
export type FoundMessage = typeof FoundMessage.Type;

export interface PersonData {
  messages: ReadonlyArray<FoundMessage>;
  /** Browsers whose measurement events are deleted with the messages. */
  browsers: number;
  events: number;
}

// Lists are passed as one JSON parameter, because D1 binds at most 100 parameters per statement.
const json = (values: ReadonlyArray<string>) => JSON.stringify(values);

/**
 * Finds everything stored about one person:
 * - the contact messages sent with that email address or phone number, or with the identifier
 *   given (a message, a visit, or any visit from a browser);
 * - every measurement event from the visits and browsers linked to those messages or to the
 *   identifier given.
 */
function collect(query: PersonQuery) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const email = query.kind === 'email' ? query.email : null;
    const phone = query.kind === 'phone' ? query.phone : null;
    const id = query.kind === 'id' ? query.id : null;
    const messages = yield* SqlSchema.findAll({
      Request: Schema.Void,
      Result: FoundMessage,
      execute: () => sql`
        SELECT id, created_at, name, company, email, phone, visit_id
        FROM contact_messages
        WHERE lower(email) = ${email}
          OR phone = ${phone}
          OR id = ${id}
          OR visit_id = ${id}
          OR visit_id IN (SELECT visit_id FROM events WHERE visitor_id = ${id})
        ORDER BY created_at DESC`,
    })(undefined);
    const visits = [
      ...new Set([
        ...messages.flatMap((message) => (message.visit_id ? [message.visit_id] : [])),
        ...(id ? [id] : []),
      ]),
    ];
    const browsers = (yield* sql<{ visitor_id: string }>`
      SELECT DISTINCT visitor_id FROM events
      WHERE visitor_id IS NOT NULL
        AND (visitor_id = ${id} OR visit_id IN (SELECT value FROM json_each(${json(visits)})))`).map(
      (row) => row.visitor_id,
    );
    return { messages, visits, browsers };
  });
}

/** Shows what an erasure would delete, without deleting anything. */
export function findPersonData(query: PersonQuery) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const { messages, visits, browsers } = yield* collect(query);
    const [count] = yield* sql<{ count: number }>`
      SELECT COUNT(*) AS count FROM events
      WHERE visit_id IN (SELECT value FROM json_each(${json(visits)}))
        OR visitor_id IN (SELECT value FROM json_each(${json(browsers)}))`;
    return { messages, browsers: browsers.length, events: count?.count ?? 0 } satisfies PersonData;
  });
}

const Erasure = Schema.Struct({
  id: Schema.Number,
  created_at: Schema.Number,
  admin: Schema.String,
  messages_deleted: Schema.Number,
  events_deleted: Schema.Number,
});
export type Erasure = typeof Erasure.Type;

/**
 * Deletes everything `findPersonData` finds and records the erasure, without any detail about
 * the person. Measurement events go first, so if the messages cannot be deleted, running the
 * request again still finds them and the events linked to them.
 */
export function erasePersonData(query: PersonQuery, admin: string) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const { messages, visits, browsers } = yield* collect(query);
    const events = yield* sql<{ id: number }>`
      DELETE FROM events
      WHERE visit_id IN (SELECT value FROM json_each(${json(visits)}))
        OR visitor_id IN (SELECT value FROM json_each(${json(browsers)}))
      RETURNING id`;
    const deleted = yield* sql<{ id: string }>`
      DELETE FROM contact_messages
      WHERE id IN (SELECT value FROM json_each(${json(messages.map((message) => message.id))}))
      RETURNING id`;
    const now = yield* Clock.currentTimeMillis;
    const [logged] = yield* sql<{ id: number }>`
      INSERT INTO erasures (created_at, admin, messages_deleted, events_deleted)
      VALUES (${now}, ${admin}, ${deleted.length}, ${events.length})
      RETURNING id`;
    return {
      id: logged?.id ?? 0,
      created_at: now,
      admin,
      messages_deleted: deleted.length,
      events_deleted: events.length,
    } satisfies Erasure;
  });
}

export function loadErasure(id: number) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    return yield* SqlSchema.findOneOption({
      Request: Schema.Number,
      Result: Erasure,
      execute: (request) => sql`SELECT * FROM erasures WHERE id = ${request}`,
    })(id);
  });
}

export function loadErasures(limit = 20) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    return yield* SqlSchema.findAll({
      Request: Schema.Number,
      Result: Erasure,
      execute: (request) => sql`SELECT * FROM erasures ORDER BY id DESC LIMIT ${request}`,
    })(limit);
  });
}
