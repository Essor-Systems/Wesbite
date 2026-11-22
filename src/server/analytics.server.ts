import { Clock, Context, Effect, Layer } from 'effect';
import { and, count, desc, eq, gte, lt, sql } from 'drizzle-orm';
import {
  buildReport,
  ENGAGED_VISIT_MS,
  EVENT_RETENTION_MS,
  MAX_EVENTS_PER_VISIT,
  MAX_VISIT_ACTIVE_MS,
  type EventBatch,
  type LogEntry,
  type Report,
  type EventType,
  type ServerEventType,
  type TypeCount,
  type VariantRow,
} from '~/shared/analytics';
import type { Variant } from '~/shared/experiment';
import type { AdminSession } from './access.server';
import { Database, type DatabaseError } from './db.server';
import { events } from './db/schema';

// D1 allows at most 100 bound parameters per statement; each event row binds 7.
const INSERT_CHUNK = 14;

type NewEvent = typeof events.$inferInsert;

/** Compares the event type column with a known type, so the report cannot name one that is not. */
const isType = (type: EventType) => sql`${events.type} = ${type}`;

export interface ServerEvent {
  visitId: string;
  visitorId: string | null;
  variant: Variant;
  type: ServerEventType;
  target?: string | undefined;
}

/** The A/B test's event log: writes from browsers and the server, and the dashboard's reads. */
export class Analytics extends Context.Service<
  Analytics,
  {
    /** Stores a browser batch, ignoring events once a visit reaches its event cap. */
    recordClientEvents(input: {
      batch: EventBatch;
      visitorId: string | null;
    }): Effect.Effect<number, DatabaseError>;
    recordServerEvent(event: ServerEvent): Effect.Effect<void, DatabaseError>;
    /** The A/B test results, for admins only. */
    report(input: {
      since: number;
      logLimit?: number;
    }): Effect.Effect<Report, DatabaseError, AdminSession>;
    purgeExpired: Effect.Effect<void, DatabaseError>;
  }
>()('essor/Analytics') {
  static readonly layer: Layer.Layer<Analytics, never, Database> = Layer.effect(
    Analytics,
    Effect.gen(function* () {
      const db = yield* Database;

      const insertEvents = Effect.fn('Analytics.insertEvents')(function* (
        rows: ReadonlyArray<NewEvent>,
      ) {
        for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
          yield* db.insert(events).values(rows.slice(start, start + INSERT_CHUNK));
        }
      });

      const recordClientEvents = Effect.fn('Analytics.recordClientEvents')(function* ({
        batch,
        visitorId,
      }: {
        batch: EventBatch;
        visitorId: string | null;
      }) {
        const now = yield* Clock.currentTimeMillis;
        const [stored] = yield* db
          .select({ count: count() })
          .from(events)
          .where(eq(events.visitId, batch.visitId));
        const room = MAX_EVENTS_PER_VISIT - (stored?.count ?? 0);
        if (room <= 0) return 0;
        const rows = batch.events.slice(0, room).map((event): NewEvent => ({
          visitId: batch.visitId,
          visitorId,
          variant: batch.variant,
          type: event.type,
          target: event.target ?? null,
          value: event.value ?? null,
          createdAt: now,
        }));
        yield* insertEvents(rows);
        return rows.length;
      });

      const recordServerEvent = Effect.fn('Analytics.recordServerEvent')(function* (
        event: ServerEvent,
      ) {
        const now = yield* Clock.currentTimeMillis;
        yield* insertEvents([
          {
            visitId: event.visitId,
            visitorId: event.visitorId,
            variant: event.variant,
            type: event.type,
            target: event.target ?? null,
            value: null,
            createdAt: now,
          },
        ]);
      });

      /** One row per visit that loaded the page, then one row per variant. */
      const variantRows = (since: number) => {
        const visits = db.$with('visits').as(
          db
            .select({
              visitId: events.visitId,
              variant: sql<Variant>`min(${events.variant})`.as('variant'),
              visitorId: sql<string | null>`max(${events.visitorId})`.as('visitor_id'),
              started: sql<number>`max(${isType('form_start')})`.as('started'),
              submitted: sql<number>`max(${isType('form_submitted')})`.as('submitted'),
              activeMs:
                sql<number>`min(sum(case when ${isType('engagement')} then ${events.value} else 0 end), ${MAX_VISIT_ACTIVE_MS})`.as(
                  'active_ms',
                ),
            })
            .from(events)
            .where(gte(events.createdAt, since))
            .groupBy(events.visitId)
            .having(sql`max(${isType('page_view')}) = 1`),
        );
        return db
          .with(visits)
          .select({
            variant: visits.variant,
            visits: count(),
            visitors: sql<number>`count(distinct ${visits.visitorId})`.mapWith(Number),
            formStarts: sql<number>`sum(${visits.started})`.mapWith(Number),
            submissions: sql<number>`sum(${visits.submitted})`.mapWith(Number),
            avgActiveMs: sql<number | null>`avg(${visits.activeMs})`.mapWith(Number),
            engagedVisits: sql<number>`sum(${visits.activeMs} >= ${ENGAGED_VISIT_MS})`.mapWith(
              Number,
            ),
          })
          .from(visits)
          .groupBy(visits.variant);
      };

      const report = Effect.fn('Analytics.report')(function* ({
        since,
        logLimit = 100,
      }: {
        since: number;
        logLimit?: number;
      }) {
        const rows: VariantRow[] = yield* variantRows(since);
        const typeCounts: TypeCount[] = yield* db
          .select({ variant: events.variant, type: events.type, count: count() })
          .from(events)
          .where(gte(events.createdAt, since))
          .groupBy(events.variant, events.type)
          .orderBy(events.type);
        const log: LogEntry[] = yield* db
          .select({
            id: events.id,
            visitId: events.visitId,
            variant: events.variant,
            type: events.type,
            target: events.target,
            value: events.value,
            createdAt: events.createdAt,
          })
          .from(events)
          .where(gte(events.createdAt, since))
          .orderBy(desc(events.id))
          .limit(logLimit);
        return buildReport({ rows, typeCounts, log });
      });

      const purgeExpired = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        yield* db.delete(events).where(and(lt(events.createdAt, now - EVENT_RETENTION_MS)));
      }).pipe(Effect.withSpan('Analytics.purgeExpired'));

      return Analytics.of({ recordClientEvents, recordServerEvent, report, purgeExpired });
    }),
  );
}
