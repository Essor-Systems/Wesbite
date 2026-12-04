import { Schema } from 'effect';
import { VARIANT_LABELS, VARIANTS, type Variant } from './experiment';
import { CLIENT_EVENT_TYPES, type ClientEventType } from './tracking';

export { CLIENT_EVENT_TYPES, type ClientEventType, type TrackedEvent } from './tracking';
export type ServerEventType = 'form_submitted' | 'form_error';
/** Every type the event log can hold. */
export type EventType = ClientEventType | ServerEventType;

export const MAX_BATCH_EVENTS = 40;
export const MAX_EVENTS_PER_VISIT = 1_000;
/** Longer visits count as 30 minutes, so a forgotten open tab cannot skew the averages. */
export const MAX_VISIT_ACTIVE_MS = 30 * 60_000;
export const ENGAGED_VISIT_MS = 30_000;
/** 25 months, the CNIL retention limit for audience-measurement data. */
export const EVENT_RETENTION_MS = 25 * 30 * 24 * 60 * 60_000;

const ClientEvent = Schema.Struct({
  type: Schema.Literals(CLIENT_EVENT_TYPES),
  target: Schema.optional(Schema.NullOr(Schema.String.check(Schema.isMaxLength(200)))),
  value: Schema.optional(
    Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3_600_000 }))),
  ),
});

/** What the browser posts to /api/events. */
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

export interface VariantRow {
  variant: Variant;
  visits: number;
  visitors: number;
  formStarts: number;
  submissions: number;
  avgActiveMs: number | null;
  engagedVisits: number;
}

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

/** One entry per variant, including variants with no visit yet. */
export function variantStats(rows: ReadonlyArray<VariantRow>): VariantStats[] {
  return VARIANTS.map((variant) => {
    const row = rows.find((candidate) => candidate.variant === variant);
    const visits = row?.visits ?? 0;
    return {
      variant,
      label: VARIANT_LABELS[variant],
      visits,
      visitors: row?.visitors ?? 0,
      formStarts: row?.formStarts ?? 0,
      submissions: row?.submissions ?? 0,
      startRate: rate(row?.formStarts ?? 0, visits),
      submissionRate: rate(row?.submissions ?? 0, visits),
      avgActiveMs: row?.avgActiveMs ?? 0,
      engagedRate: rate(row?.engagedVisits ?? 0, visits),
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

/**
 * Whether the first version of `ranked` really sends more forms than every other one. The leader
 * is picked after seeing the data, so the p-value is corrected for every pair of versions
 * (Bonferroni). Returns null while any comparison is undefined.
 */
export function leaderSignificance(ranked: ReadonlyArray<VariantStats>): { pValue: number } | null {
  const [leader, ...others] = ranked;
  if (!leader || others.length === 0) return null;
  const outcome = (row: VariantStats) => ({ successes: row.submissions, trials: row.visits });
  let worst = 0;
  for (const other of others) {
    const test = compareRates(outcome(leader), outcome(other));
    if (!test) return null;
    worst = Math.max(worst, test.pValue);
  }
  const pairs = (ranked.length * (ranked.length - 1)) / 2;
  return { pValue: Math.min(1, worst * pairs) };
}

export interface TypeCount {
  variant: Variant;
  type: EventType;
  count: number;
}

export interface LogEntry {
  id: number;
  visitId: string;
  variant: Variant;
  type: EventType;
  target: string | null;
  value: number | null;
  createdAt: number;
}

export interface Report {
  stats: VariantStats[];
  byFormUse: VariantStats[];
  byTimeOnPage: VariantStats[];
  significance: { pValue: number } | null;
  typeCounts: TypeCount[];
  log: LogEntry[];
}

/** Assembles the dashboard from the three database reads. */
export function buildReport(input: {
  rows: ReadonlyArray<VariantRow>;
  typeCounts: ReadonlyArray<TypeCount>;
  log: ReadonlyArray<LogEntry>;
}): Report {
  const stats = variantStats(input.rows);
  const byFormUse = rankByFormUse(stats);
  return {
    stats,
    byFormUse,
    byTimeOnPage: rankByTimeOnPage(stats),
    significance: leaderSignificance(byFormUse),
    typeCounts: [...input.typeCounts],
    log: [...input.log],
  };
}
