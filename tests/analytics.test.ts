import { describe, expect, test } from 'bun:test';
import { Effect, Exit } from 'effect';
import {
  compareRates,
  decodeEventBatch,
  MAX_EVENTS_PER_VISIT,
  MAX_VISIT_ACTIVE_MS,
  type EventBatch,
} from '~/shared/analytics';
import { parseVariant, pickVariant, resolveVisit } from '~/shared/experiment';
import { Analytics } from '~/server/analytics.server';
import { countRows, testApp } from './support/database';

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
    const app = testApp();
    const [a1, a2, b1, b2, b3] = [visit(), visit(), visit(), visit(), visit()];
    const report = await app.run(
      Effect.gen(function* () {
        const analytics = yield* Analytics;
        // Variant A: two visits, one long, no submissions.
        yield* analytics.recordClientEvents({
          batch: batch(a1, 'video', [
            { type: 'page_view' },
            { type: 'engagement', value: 50_000 },
            { type: 'engagement', value: 40_000 },
          ]),
          visitorId: visitor,
        });
        yield* analytics.recordClientEvents({
          batch: batch(a2, 'video', [
            { type: 'page_view' },
            { type: 'form_start', target: 'name' },
          ]),
          visitorId: null,
        });
        // Variant B: three visits, two submissions, short stays.
        for (const id of [b1, b2, b3]) {
          yield* analytics.recordClientEvents({
            batch: batch(id, 'offer', [
              { type: 'page_view' },
              { type: 'form_start', target: 'name' },
              { type: 'engagement', value: 10_000 },
            ]),
            visitorId: null,
          });
        }
        for (const id of [b1, b2]) {
          yield* analytics.recordServerEvent({
            visitId: id,
            visitorId: null,
            variant: 'offer',
            type: 'form_submitted',
          });
        }
        // Events without a page view (for example a bot posting directly) are not visits.
        yield* analytics.recordServerEvent({
          visitId: visit(),
          visitorId: null,
          variant: 'video',
          type: 'form_error',
        });
        return yield* analytics.report({ since: 0 });
      }),
    );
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
    await app.dispose();
  });

  test('caps a visit’s time and its number of stored events', async () => {
    const app = testApp();
    const id = visit();
    const engagement = Array.from({ length: 40 }, () => ({
      type: 'engagement' as const,
      value: 3_600_000,
    }));
    const { stored, report } = await app.run(
      Effect.gen(function* () {
        const analytics = yield* Analytics;
        let total = yield* analytics.recordClientEvents({
          batch: batch(id, 'video', [{ type: 'page_view' }]),
          visitorId: null,
        });
        while (total < MAX_EVENTS_PER_VISIT + 100) {
          const added = yield* analytics.recordClientEvents({
            batch: batch(id, 'video', engagement),
            visitorId: null,
          });
          if (added === 0) break;
          total += added;
        }
        return {
          stored: yield* countRows('events'),
          report: yield* analytics.report({ since: 0 }),
        };
      }),
    );
    expect(stored).toBe(MAX_EVENTS_PER_VISIT);
    expect(report.stats.find((s) => s.variant === 'video')?.avgActiveMs).toBe(MAX_VISIT_ACTIVE_MS);
    await app.dispose();
  });

  test('reports empty variants with zero rates', async () => {
    const app = testApp();
    const report = await app.run(Analytics.use((analytics) => analytics.report({ since: 0 })));
    expect(report.stats.map((s) => [s.variant, s.visits, s.submissionRate])).toEqual([
      ['video', 0, 0],
      ['offer', 0, 0],
    ]);
    expect(report.significance).toBeNull();
    await app.dispose();
  });

  test('only reports events since the start of the period', async () => {
    const app = testApp();
    const report = await app.run(
      Effect.gen(function* () {
        const analytics = yield* Analytics;
        yield* analytics.recordClientEvents({
          batch: batch(visit(), 'video', [{ type: 'page_view' }]),
          visitorId: null,
        });
        return yield* analytics.report({ since: Date.now() + 60_000 });
      }),
    );
    expect(report.log).toEqual([]);
    await app.dispose();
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

  test('keeps a visitor’s variant and browser, and lets the team preview a version', () => {
    const browser = crypto.randomUUID();
    const returning = resolveVisit({
      variantCookie: 'offer',
      visitorCookie: browser,
      random: () => 0,
    });
    expect(returning).toEqual({ variant: 'offer', visitorId: browser, newVisitor: false });
    const preview = resolveVisit({
      preview: 'video',
      variantCookie: 'offer',
      visitorCookie: browser,
    });
    expect(preview.variant).toBe('video');
    const stranger = resolveVisit({
      variantCookie: 'nope',
      visitorCookie: 'forged',
      random: () => 0.99,
    });
    expect(stranger.variant).toBe('offer');
    expect(stranger.newVisitor).toBe(true);
    expect(stranger.visitorId).not.toBe('forged');
  });
});
