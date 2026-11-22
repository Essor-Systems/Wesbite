import { Clock, Context, Effect, Layer } from 'effect';
import { and, count, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import parsePhoneNumber from 'libphonenumber-js/max';
import { isUuid } from '~/shared/experiment';
import { AdminSession } from './access.server';
import { Database, type DatabaseError } from './db.server';
import { contactMessages, erasures, events } from './db/schema';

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

export interface FoundMessage {
  id: string;
  createdAt: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  visitId: string | null;
}

export interface PersonData {
  messages: FoundMessage[];
  /** Browsers whose measurement events are deleted with the messages. */
  browsers: number;
  events: number;
}

export interface Erasure {
  id: number;
  createdAt: number;
  admin: string;
  messagesDeleted: number;
  eventsDeleted: number;
}

// Lists are passed as one JSON parameter, because D1 binds at most 100 parameters per statement.
const inJson = (values: ReadonlyArray<string>) =>
  sql`(select value from json_each(${JSON.stringify(values)}))`;

/** Finds, shows and deletes everything stored about one person, for RGPD erasure requests. */
export class Erasures extends Context.Service<
  Erasures,
  {
    /** Shows what an erasure would delete, without deleting anything. */
    find(query: PersonQuery): Effect.Effect<PersonData, DatabaseError, AdminSession>;
    /**
     * Deletes everything `find` finds and records the erasure, without any detail about the
     * person, under the signed-in admin's address. Measurement events go first, so if the
     * messages cannot be deleted, running the request again still finds them and the events
     * linked to them.
     */
    erase(query: PersonQuery): Effect.Effect<Erasure, DatabaseError, AdminSession>;
    history(limit?: number): Effect.Effect<Erasure[], DatabaseError, AdminSession>;
  }
>()('essor/Erasures') {
  static readonly layer: Layer.Layer<Erasures, never, Database> = Layer.effect(
    Erasures,
    Effect.gen(function* () {
      const db = yield* Database;

      /**
       * Everything stored about one person:
       * - the contact messages sent with that email address or phone number, or with the
       *   identifier given (a message, a visit, or any visit from a browser);
       * - every measurement event from the visits and browsers linked to those messages or to
       *   the identifier given.
       */
      const collect = Effect.fn('Erasures.collect')(function* (query: PersonQuery) {
        const matches = (() => {
          switch (query.kind) {
            case 'email':
              return eq(sql`lower(${contactMessages.email})`, query.email);
            case 'phone':
              return eq(contactMessages.phone, query.phone);
            case 'id':
              return or(
                eq(contactMessages.id, query.id),
                eq(contactMessages.visitId, query.id),
                inArray(
                  contactMessages.visitId,
                  db
                    .select({ visitId: events.visitId })
                    .from(events)
                    .where(eq(events.visitorId, query.id)),
                ),
              );
          }
        })();
        const messages: FoundMessage[] = yield* db
          .select({
            id: contactMessages.id,
            createdAt: contactMessages.createdAt,
            name: contactMessages.name,
            company: contactMessages.company,
            email: contactMessages.email,
            phone: contactMessages.phone,
            visitId: contactMessages.visitId,
          })
          .from(contactMessages)
          .where(matches)
          .orderBy(desc(contactMessages.createdAt));
        const visits = [
          ...new Set([
            ...messages.flatMap((message) => (message.visitId ? [message.visitId] : [])),
            ...(query.kind === 'id' ? [query.id] : []),
          ]),
        ];
        const linked = or(
          query.kind === 'id' ? eq(events.visitorId, query.id) : undefined,
          inArray(events.visitId, inJson(visits)),
        );
        const browsers = (yield* db
          .selectDistinct({ visitorId: events.visitorId })
          .from(events)
          .where(and(isNotNull(events.visitorId), linked))).flatMap((row) =>
          row.visitorId ? [row.visitorId] : [],
        );
        return { messages, visits, browsers };
      });

      const eventsOf = (visits: ReadonlyArray<string>, browsers: ReadonlyArray<string>) =>
        or(inArray(events.visitId, inJson(visits)), inArray(events.visitorId, inJson(browsers)));

      const find = Effect.fn('Erasures.find')(function* (query: PersonQuery) {
        const { messages, visits, browsers } = yield* collect(query);
        const [found] = yield* db
          .select({ count: count() })
          .from(events)
          .where(eventsOf(visits, browsers));
        return { messages, browsers: browsers.length, events: found?.count ?? 0 };
      });

      const erase = Effect.fn('Erasures.erase')(function* (query: PersonQuery) {
        const { email: admin } = yield* AdminSession;
        const { messages, visits, browsers } = yield* collect(query);
        const deletedEvents = yield* db
          .delete(events)
          .where(eventsOf(visits, browsers))
          .returning({ id: events.id });
        const deletedMessages = yield* db
          .delete(contactMessages)
          .where(inArray(contactMessages.id, inJson(messages.map((message) => message.id))))
          .returning({ id: contactMessages.id });
        const now = yield* Clock.currentTimeMillis;
        const [logged] = yield* db
          .insert(erasures)
          .values({
            createdAt: now,
            admin,
            messagesDeleted: deletedMessages.length,
            eventsDeleted: deletedEvents.length,
          })
          .returning();
        return logged!;
      });

      const history = Effect.fn('Erasures.history')(function* (limit = 20) {
        return yield* db.select().from(erasures).orderBy(desc(erasures.id)).limit(limit);
      });

      return Erasures.of({ find, erase, history });
    }),
  );
}
