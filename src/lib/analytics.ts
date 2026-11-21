import { Clock, Effect, Schema } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import * as SqlSchema from 'effect/sql/SqlSchema';
import { VARIANTS, VARIANT_LABELS, type Variant } from './experiment';

/** Events the browser may report. Form outcomes are only recorded by the server. */
export const CLIENT_EVENT_TYPES = [
  'page_view',
  'navigate',
  'form_start',
  'form_field',
  'form_attempt',
  'scroll_depth',
  'engagement',
] as const;
export type ServerEventType = 'form_submitted' | 'form_error';

export const MAX_BATCH_EVENTS = 40;
export const MAX_EVENTS_PER_VISIT = 1_000;
/** Longer visits count as 30 minutes, so a forgotten open tab cannot skew the averages. */
export const MAX_VISIT_ACTIVE_MS = 30 * 60_000;
export const ENGAGED_VISIT_MS = 30_000;
/** 25 months, the CNIL retention limit for audience-measurement data. */
export const EVENT_RETENTION_MS = 25 * 30 * 24 * 60 * 60_000;
// D1 allows at most 100 bound parameters per statement; each event row binds 7.
const INSERT_CHUNK = 14;

const ClientEvent = Schema.Struct({
  type: Schema.Literals(CLIENT_EVENT_TYPES),
  target: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(200)))),
  value: Schema.optional(
    Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3_600_000 }))),
  ),
});
export const EventBatch = Schema.Struct({
  visitId: Schema.String.check(Schema.isUUID(4)),
  variant: Schema.Literals(VARIANTS),
  events: Schema.Array(ClientEvent).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_BATCH_EVENTS),
  ),
});
export type EventBatch = typeof EventBatch.Type;
export const decodeEventBatch = Schema.decodeUnknownEffect(Schema.fromJsonString(EventBatch));

type EventRow = {
  visit_id: string;
  visitor_id: string | null;
  variant: Variant;
  type: string;
  target: string | null;
  value: number | null;
  created_at: number;
};

function insertEvents(rows: ReadonlyArray<EventRow>) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
      const [first, ...rest] = rows.slice(start, start + INSERT_CHUNK);
      if (first) yield* sql`INSERT INTO events ${sql.insert([first, ...rest])}`;
    }
  });
}

/** Stores a browser batch, ignoring events once a visit reaches its event cap. */
export function recordClientEvents({
  batch,
  visitorId,
}: {
  batch: EventBatch;
  visitorId: string | null;
}) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    const [stored] = yield* sql<{ count: number }>`
      SELECT COUNT(*) AS count FROM events WHERE visit_id = ${batch.visitId}`;
    const room = MAX_EVENTS_PER_VISIT - (stored?.count ?? 0);
    if (room <= 0) return 0;
    const rows = batch.events.slice(0, room).map((event): EventRow => ({
      visit_id: batch.visitId,
      visitor_id: visitorId,
      variant: batch.variant,
      type: event.type,
      target: event.target ?? null,
      value: event.value ?? null,
      created_at: now,
    }));
    yield* insertEvents(rows);
    return rows.length;
  });
}

export function recordServerEvent(event: {
  visitId: string;
  visitorId: string | null;
  variant: Variant;
  type: ServerEventType;
  target?: string | undefined;
}) {
  return Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    yield* insertEvents([
      {
        visit_id: event.visitId,
        visitor_id: event.visitorId,
        variant: event.variant,
        type: event.type,
        target: event.target ?? null,
        value: null,
        created_at: now,
      },
    ]);
  });
}

const Count = Schema.Number;
const VariantRow = Schema.Struct({
  variant: Schema.Literals(VARIANTS),
  visits: Count,
  visitors: Count,
  form_starts: Count,
  submissions: Count,
  avg_active_ms: Schema.NullOr(Schema.Number),
  engaged_visits: Count,
});
const Since = Schema.Struct({ since: Schema.Number });

const variantRows = (sql: SqlClient) =>
  SqlSchema.findAll({
    Request: Since,
    Result: VariantRow,
    execute: ({ since }) => sql`
      WITH visits AS (
        SELECT
          visit_id,
          MIN(variant) AS variant,
          MAX(visitor_id) AS visitor_id,
          MAX(type = 'form_start') AS started,
          MAX(type = 'form_submitted') AS submitted,
          MIN(SUM(CASE WHEN type = 'engagement' THEN value ELSE 0 END), ${MAX_VISIT_ACTIVE_MS})
            AS active_ms
        FROM events
        WHERE created_at >= ${since}
        GROUP BY visit_id
        HAVING MAX(type = 'page_view') = 1
      )
      SELECT
        variant,
        COUNT(*) AS visits,
        COUNT(DISTINCT visitor_id) AS visitors,
        SUM(started) AS form_starts,
        SUM(submitted) AS submissions,
        AVG(active_ms) AS avg_active_ms,
        SUM(active_ms >= ${ENGAGED_VISIT_MS}) AS engaged_visits
      FROM visits
      GROUP BY variant`,
  });

export interface VariantStats {
  variant: Variant;
  label: string;
  visits: number;
  visitors: number;
  formStarts: number;
  submissions: number;
  /** Share of visits that interacted with the form. */
  startRate: number;
  /** Share of visits that sent the form successfully. */
  submissionRate: number;
  avgActiveMs: number;
  engagedRate: number;
}

const rate = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

export function variantStats(rows: ReadonlyArray<typeof VariantRow.Type>): VariantStats[] {
  return VARIANTS.map((variant) => {
    const row = rows.find((candidate) => candidate.variant === variant);
    const visits = row?.visits ?? 0;
    return {
      variant,
      label: VARIANT_LABELS[variant],
      visits,
      visitors: row?.visitors ?? 0,
      formStarts: row?.form_starts ?? 0,
      submissions: row?.submissions ?? 0,
      startRate: rate(row?.form_starts ?? 0, visits),
      submissionRate: rate(row?.submissions ?? 0, visits),
      avgActiveMs: row?.avg_active_ms ?? 0,
      engagedRate: rate(row?.engaged_visits ?? 0, visits),
    };
  });
}

export const rankByFormUse = (stats: ReadonlyArray<VariantStats>) =>
  stats.toSorted(
    (a, b) =>
      b.submissionRate - a.submissionRate || b.startRate - a.startRate || b.visits - a.visits,
  );

export const rankByTimeOnPage = (stats: ReadonlyArray<VariantStats>) =>
  stats.toSorted((a, b) => b.avgActiveMs - a.avgActiveMs || b.engagedRate - a.engagedRate);

/** Abramowitz and Stegun 7.1.26, accurate to about 1.5e-7. */
function normalCdf(z: number) {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-((z * z) / 2));
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** Two-sided two-proportion z-test. Returns null when the test is undefined. */
export function compareRates(
  a: { successes: number; trials: number },
  b: { successes: number; trials: number },
): { z: number; pValue: number } | null {
  if (a.trials === 0 || b.trials === 0) return null;
  const pooled = (a.successes + b.successes) / (a.trials + b.trials);
  if (pooled === 0 || pooled === 1) return null;
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.trials + 1 / b.trials));
  const z = (a.successes / a.trials - b.successes / b.trials) / se;
  return { z, pValue: 2 * (1 - normalCdf(Math.abs(z))) };
}

const TypeCountRow = Schema.Struct({
  variant: Schema.Literals(VARIANTS),
  type: Schema.String,
  count: Count,
});
const LogRow = Schema.Struct({
  id: Schema.Number,
  visit_id: Schema.String,
  variant: Schema.Literals(VARIANTS),
  type: Schema.String,
  target: Schema.NullOr(Schema.String),
  value: Schema.NullOr(Schema.Number),
  created_at: Schema.Number,
});
export type LogEntry = typeof LogRow.Type;

export function loadReport({ since, logLimit = 100 }: { since: number; logLimit?: number }) {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const stats = variantStats(yield* variantRows(sql)({ since }));
    const typeCounts = yield* SqlSchema.findAll({
      Request: Since,
      Result: TypeCountRow,
      execute: (request) => sql`
        SELECT variant, type, COUNT(*) AS count
        FROM events
        WHERE created_at >= ${request.since}
        GROUP BY variant, type
        ORDER BY type`,
    })({ since });
    const log = yield* SqlSchema.findAll({
      Request: Schema.Struct({ since: Schema.Number, limit: Schema.Number }),
      Result: LogRow,
      execute: (request) => sql`
        SELECT id, visit_id, variant, type, target, value, created_at
        FROM events
        WHERE created_at >= ${request.since}
        ORDER BY id DESC
        LIMIT ${request.limit}`,
    })({ since, limit: logLimit });
    const [first, second] = stats;
    const significance =
      first && second
        ? compareRates(
            { successes: first.submissions, trials: first.visits },
            { successes: second.submissions, trials: second.visits },
          )
        : null;
    return {
      stats,
      byFormUse: rankByFormUse(stats),
      byTimeOnPage: rankByTimeOnPage(stats),
      significance,
      typeCounts,
      log,
    };
  });
}
export type Report = Effect.Success<ReturnType<typeof loadReport>>;

export function purgeExpiredEvents() {
  return Effect.gen(function* () {
    const sql = yield* SqlClient;
    const now = yield* Clock.currentTimeMillis;
    yield* sql`DELETE FROM events WHERE created_at < ${now - EVENT_RETENTION_MS}`;
  });
}
