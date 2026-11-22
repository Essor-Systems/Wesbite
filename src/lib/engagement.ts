/**
 * Active time on a page, as a small state machine so the clock cannot be read in a state where it
 * means nothing. A page is either hidden, or visible with the moment its current stretch began and
 * the visitor's last interaction. Every transition returns the next state and the milliseconds to
 * credit; nothing is stored outside the state.
 *
 *   hidden ──show──▶ visible ──hide──▶ hidden
 *                      ▲   │
 *                      └───┘ tick / interact (credit active time, keep counting)
 */
export type Visible = {
  kind: 'visible';
  /** Start of the stretch not yet credited. */
  since: number;
  lastInteraction: number;
};
export type Presence = { kind: 'hidden' } | Visible;

export interface Step<P extends Presence = Presence> {
  presence: P;
  /** Active milliseconds to report; 0 when there is nothing to report. */
  credit: number;
}

/** Time without any interaction stops counting after a minute. */
export const IDLE_AFTER_MS = 60_000;

export const hidden: Presence = { kind: 'hidden' };

/** A page that has just become visible. A visitor who just opened it counts as active. */
export const visible = (now: number): Visible => ({
  kind: 'visible',
  since: now,
  lastInteraction: now,
});

function credit(presence: Visible, now: number): Step<Visible> {
  const end = Math.min(now, presence.lastInteraction + IDLE_AFTER_MS);
  const elapsed = Math.round(end - presence.since);
  return { presence: { ...presence, since: now }, credit: Math.max(0, elapsed) };
}

/** Credits the active time up to `now` and keeps counting from there. */
export function tick(presence: Presence, now: number): Step {
  return presence.kind === 'hidden' ? { presence, credit: 0 } : credit(presence, now);
}

/**
 * The visitor did something. Returning from idle credits the active stretch before the idle gap
 * and starts a new one, instead of crediting the gap.
 */
export function interact(presence: Presence, now: number): Step {
  if (presence.kind === 'hidden') return { presence, credit: 0 };
  const settled: Step<Visible> =
    now - presence.lastInteraction > IDLE_AFTER_MS
      ? credit(presence, now)
      : { presence, credit: 0 };
  return { ...settled, presence: { ...settled.presence, lastInteraction: now } };
}

/** The page was hidden or left: credits what is owed and stops counting. */
export function hide(presence: Presence, now: number): Step {
  return { presence: hidden, credit: tick(presence, now).credit };
}
