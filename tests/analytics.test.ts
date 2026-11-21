import { describe, expect, test } from 'bun:test';
import { Effect, Exit } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import {
  compareRates,
  decodeEventBatch,
  loadReport,
  MAX_EVENTS_PER_VISIT,
  MAX_VISIT_ACTIVE_MS,
  recordClientEvents,
  recordServerEvent,
  type EventBatch,
} from '../src/lib/analytics';
import { pickVariant, parseVariant } from '../src/lib/experiment';
import { runWith, testDatabase } from './support/database';

const visitor = '0b6d3c0e-1f6a-4c7e-9a4b-2f1d8e7c6b5a';
const batch = (visitId: string, variant: EventBatch['variant'], events: EventBatch['events']) => ({
  visitId,
  variant,
  events,
});
const visit = () => crypto.randomUUID();

describe('event batches', () => {
  test('accepts browser events and rejects server-only or malformed ones', async () => {
    const ok = await Effect.runPromiseExit(
      decodeEventBatch(
        JSON.stringify(
          batch(visit(), 'offer', [{ type: 'page_view', target: 'direct', value: 390 }]),
        ),
      ),
    );
    expect(Exit.isSuccess(ok)).toBe(true);
    for (const bad of [
      batch(visit(), 'offer', [{ type: 'form_submitted' as 'page_view' }]),
      batch(visit(), 'other' as 'offer', [{ type: 'page_view' }]),
      batch('not-a-uuid', 'video', [{ type: 'page_view' }]),
      batch(visit(), 'video', []),
      batch(visit(), 'video', [{ type: 'engagement', value: -1 }]),
    ]) {
      const exit = await Effect.runPromiseExit(decodeEventBatch(JSON.stringify(bad)));
      expect(Exit.isFailure(exit)).toBe(true);
    }
  });
});

describe('analytics report', () => {
  test('ranks variants by form use per visit and by time on page', async () => {
    const db = testDatabase();
    const [a1, a2, b1, b2, b3] = [visit(), visit(), visit(), visit(), visit()];
    await runWith(
      db,
      Effect.gen(function* () {
        // Variant A: two visits, one long, no submissions.
        yield* recordClientEvents({
          batch: batch(a1, 'video', [
            { type: 'page_view' },
            { type: 'engagement', value: 50_000 },
            { type: 'engagement', value: 40_000 },
          ]),
          visitorId: visitor,
        });
        yield* recordClientEvents({
          batch: batch(a2, 'video', [
            { type: 'page_view' },
            { type: 'form_start', target: 'name' },
          ]),
          visitorId: null,
        });
        // Variant B: three visits, two submissions, short stays.
        for (const id of [b1, b2, b3]) {
          yield* recordClientEvents({
            batch: batch(id, 'offer', [
              { type: 'page_view' },
              { type: 'form_start', target: 'name' },
              { type: 'engagement', value: 10_000 },
            ]),
            visitorId: null,
          });
        }
        for (const id of [b1, b2]) {
          yield* recordServerEvent({
            visitId: id,
            visitorId: null,
            variant: 'offer',
            type: 'form_submitted',
          });
        }
        // Events without a page view (for example a bot posting directly) are not visits.
        yield* recordServerEvent({
          visitId: visit(),
          visitorId: null,
          variant: 'video',
          type: 'form_error',
        });
      }),
    );
    const report = await runWith(db, loadReport({ since: 0 }));
    const [first, second] = report.byFormUse;
    expect(first?.variant).toBe('offer');
    expect(first?.visits).toBe(3);
    expect(first?.submissions).toBe(2);
    expect(first?.submissionRate).toBeCloseTo(2 / 3);
    expect(first?.startRate).toBe(1);
    expect(second?.variant).toBe('video');
    expect(second?.visits).toBe(2);
    expect(second?.visitors).toBe(1);
    expect(second?.startRate).toBe(0.5);
    expect(report.byTimeOnPage[0]?.variant).toBe('video');
    expect(report.byTimeOnPage[0]?.avgActiveMs).toBe(45_000);
    expect(report.byTimeOnPage[0]?.engagedRate).toBe(0.5);
    expect(report.byTimeOnPage[1]?.avgActiveMs).toBe(10_000);
    expect(report.log[0]?.type).toBe('form_error');
    expect(report.typeCounts).toContainEqual({ variant: 'offer', type: 'form_start', count: 3 });
  });

  test('caps a visit’s time and its number of stored events', async () => {
    const db = testDatabase();
    const id = visit();
    const engagement = Array.from({ length: 40 }, () => ({
      type: 'engagement' as const,
      value: 3_600_000,
    }));
    const stored = await runWith(
      db,
      Effect.gen(function* () {
        let total = 0;
        total += yield* recordClientEvents({
          batch: batch(id, 'video', [{ type: 'page_view' }]),
          visitorId: null,
        });
        while (total < MAX_EVENTS_PER_VISIT + 100) {
          const added = yield* recordClientEvents({
            batch: batch(id, 'video', engagement),
            visitorId: null,
          });
          if (added === 0) break;
          total += added;
        }
        const sql = yield* SqlClient;
        const [row] = yield* sql<{ count: number }>`SELECT COUNT(*) AS count FROM events`;
        return row?.count;
      }),
    );
    expect(stored).toBe(MAX_EVENTS_PER_VISIT);
    const report = await runWith(db, loadReport({ since: 0 }));
    expect(report.stats.find((s) => s.variant === 'video')?.avgActiveMs).toBe(MAX_VISIT_ACTIVE_MS);
  });

  test('reports empty variants with zero rates', async () => {
    const report = await runWith(testDatabase(), loadReport({ since: 0 }));
    expect(report.stats.map((s) => [s.variant, s.visits, s.submissionRate])).toEqual([
      ['video', 0, 0],
      ['offer', 0, 0],
    ]);
    expect(report.significance).toBeNull();
  });
});

describe('statistics and assignment', () => {
  test('two-proportion z-test matches a known result', () => {
    const result = compareRates({ successes: 200, trials: 1000 }, { successes: 150, trials: 1000 });
    expect(result?.z).toBeCloseTo(2.942, 2);
    expect(result?.pValue).toBeCloseTo(0.0033, 3);
    expect(compareRates({ successes: 0, trials: 10 }, { successes: 0, trials: 10 })).toBeNull();
  });

  test('assigns both variants and parses only known ones', () => {
    expect(pickVariant(() => 0)).toBe('video');
    expect(pickVariant(() => 0.99)).toBe('offer');
    expect(parseVariant('offer')).toBe('offer');
    expect(parseVariant('admin')).toBeUndefined();
  });
});
