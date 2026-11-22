import { describe, expect, test } from 'bun:test';
import { hidden, hide, IDLE_AFTER_MS, interact, tick, visible } from '~/lib/engagement';

describe('active time', () => {
  test('credits the time a page was visible and the visitor was active', () => {
    const step = tick(visible(1_000), 11_000);
    expect(step.credit).toBe(10_000);
    // Counting continues from now, so the same time is never credited twice.
    expect(tick(step.presence, 11_000).credit).toBe(0);
    expect(tick(step.presence, 16_000).credit).toBe(5_000);
  });

  test('stops counting a minute after the last interaction', () => {
    const idle = tick(visible(0), 10 * 60_000);
    expect(idle.credit).toBe(IDLE_AFTER_MS);
    // Time already past the idle limit adds nothing more.
    expect(tick(idle.presence, 20 * 60_000).credit).toBe(0);
  });

  test('an interaction keeps the clock running', () => {
    let step = interact(visible(0), 50_000);
    expect(step.credit).toBe(0);
    step = tick(step.presence, 100_000);
    // The interaction at 50 s pushed the idle limit to 110 s, so all 100 s count.
    expect(step.credit).toBe(100_000);
  });

  test('returning from idle credits the stretch before the gap, not the gap', () => {
    const step = interact(visible(0), 5 * 60_000);
    expect(step.credit).toBe(IDLE_AFTER_MS);
    expect(step.presence).toEqual({
      kind: 'visible',
      since: 5 * 60_000,
      lastInteraction: 5 * 60_000,
    });
    expect(tick(step.presence, 5 * 60_000 + 7_000).credit).toBe(7_000);
  });

  test('a hidden page earns nothing and ignores interactions', () => {
    expect(tick(hidden, 99_000)).toEqual({ presence: hidden, credit: 0 });
    expect(interact(hidden, 99_000)).toEqual({ presence: hidden, credit: 0 });
    expect(hide(hidden, 99_000)).toEqual({ presence: hidden, credit: 0 });
  });

  test('hiding credits what is owed, then stops counting', () => {
    const step = hide(visible(2_000), 9_000);
    expect(step).toEqual({ presence: hidden, credit: 7_000 });
    // Showing it again starts a fresh stretch: the hidden time is not credited.
    expect(tick(visible(60_000), 61_000).credit).toBe(1_000);
  });
});
