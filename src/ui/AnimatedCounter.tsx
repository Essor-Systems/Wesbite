import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  omit,
  onCleanup,
  onSettled,
} from 'solid-js';
import type { JSX } from '@solidjs/web';

const FACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
// Trailing 0 makes the wrap from 9 back to 0 land seamlessly on an identical face.
const WHEEL = [...FACES, 0] as const;

// Vertical breathing room around each face so the edge mask fades cleanly while resting digits stay crisp.
const LINE = 1.5;
const FADE = `linear-gradient(to bottom,
  rgba(0,0,0,0) 0%,
  rgba(0,0,0,0.06) 5.5%,
  rgba(0,0,0,0.5) 11%,
  rgba(0,0,0,0.94) 16.5%,
  #000 22%,
  #000 78%,
  rgba(0,0,0,0.94) 83.5%,
  rgba(0,0,0,0.5) 89%,
  rgba(0,0,0,0.06) 94.5%,
  rgba(0,0,0,0) 100%)`;

const BOUNCE = 0.18;
const MAX_DECIMALS = 15;
const MAX_PAD = 24;
const MIN_DURATION = 0.01;
const MAX_DURATION = 60;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, Number.isFinite(n) ? n : low));
const isDigit = (char: string) => char >= '0' && char <= '9';

export type Grouping = 'western' | 'indian';

const EVERY_THREE = /\B(?=(\d{3})+(?!\d))/g;
const EVERY_TWO = /\B(?=(\d{2})+(?!\d))/g;

function groupDigits(whole: string, separator: string, grouping: Grouping): string {
  if (!separator) return whole;
  if (grouping !== 'indian') return whole.replace(EVERY_THREE, separator);

  const head = whole.slice(0, -3);
  if (!head) return whole;
  return `${head.replace(EVERY_TWO, separator)}${separator}${whole.slice(-3)}`;
}

interface Shape {
  readonly amount: number;
  readonly scaled: number;
  readonly places: number;
  readonly pace: number;
  readonly width: number;
}

function measure(value: number, decimals: number, padStart: number, duration: number): Shape {
  const amount = Number.isFinite(value) ? value : 0;
  const places = clamp(Math.trunc(decimals), 0, MAX_DECIMALS);
  const pad = clamp(Math.trunc(padStart), 1, MAX_PAD);
  const scaled = Math.min(Number.MAX_SAFE_INTEGER, Math.round(Math.abs(amount) * 10 ** places));

  return {
    amount,
    scaled,
    places,
    pace: clamp(duration, MIN_DURATION, MAX_DURATION),
    width: Math.max(String(scaled).length, places + pad),
  };
}

function formatNumber(
  { scaled, places, width }: Shape,
  separator: string,
  decimalSeparator: string,
  grouping: Grouping,
): string {
  const raw = String(scaled).padStart(width, '0');
  const whole = groupDigits(raw.slice(0, raw.length - places) || '0', separator, grouping);
  return places ? `${whole}${decimalSeparator}${raw.slice(raw.length - places)}` : whole;
}

type Cell =
  | { readonly kind: 'digit'; readonly key: string; readonly place: number; readonly digit: number }
  | { readonly kind: 'mark'; readonly key: string; readonly char: string };

// Keyed by distance from the right so gaining or losing leading places preserves surviving columns.
function toCells(chars: string, width: number): Cell[] {
  const cells: Cell[] = [];
  let seen = 0;
  let run = 0;

  for (const char of chars) {
    if (isDigit(char)) {
      run = 0;
      const place = width - seen++;
      cells.push({ kind: 'digit', key: `d:${place}`, place, digit: Number(char) });
    } else {
      cells.push({ kind: 'mark', key: `m:${width - seen}:${run++}`, char });
    }
  }

  return cells;
}

/**
 * Evaluates a damped spring matching Motion's `{ type: "spring", visualDuration, bounce }`
 * analytically so velocity stays continuous across mid-flight target changes at any refresh rate.
 */
function evalSpring(
  y0: number,
  v0: number,
  t: number,
  duration: number,
): { offset: number; velocity: number } {
  const zeta = 1 - BOUNCE; // 0.82
  const omega0 = (2 * Math.PI) / (duration * 1.15);
  const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega0 * t);
  const cos = Math.cos(omegaD * t);
  const sin = Math.sin(omegaD * t);
  const b = (v0 + zeta * omega0 * y0) / omegaD;

  const offset = decay * (y0 * cos + b * sin);
  const velocity =
    decay * ((b * omegaD - y0 * zeta * omega0) * cos - (y0 * omegaD + b * zeta * omega0) * sin);
  return { offset, velocity };
}

function wheelTransform(position: number): string {
  return `translate3d(0, ${(-mod(position, 10) * 100) / WHEEL.length}%, 0)`;
}

function useReducedMotion() {
  const [reduced, setReduced] = createSignal(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  onSettled(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(media.matches);
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  });

  return reduced;
}

interface DigitColumnProps {
  digit: number;
  initialDigit: number;
  direction: number;
  duration: number;
  reduced: boolean;
  fadeIn: boolean;
}

function DigitColumn(props: DigitColumnProps) {
  let slotEl: HTMLSpanElement | undefined;
  let wheelEl: HTMLSpanElement | undefined;

  let currentPos = props.initialDigit;
  let currentVel = 0;
  let goal = props.initialDigit;
  let rafId = 0;

  const stop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  onCleanup(stop);

  // Fade in columns that enter after initial mount.
  onSettled(() => {
    if (!slotEl || !props.fadeIn || props.reduced) return;
    slotEl.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 220,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  });

  // Drive the odometer wheel smoothly whenever the digit target changes.
  createEffect(
    () => ({
      digit: props.digit,
      duration: props.duration,
      reduced: props.reduced,
    }),
    ({ digit, duration, reduced }) => {
      if (!wheelEl) return;

      if (reduced) {
        stop();
        currentPos = digit;
        currentVel = 0;
        goal = digit;
        wheelEl.style.transform = wheelTransform(digit);
        return;
      }

      if (mod(goal, 10) !== digit) {
        const at = currentPos;
        const heading = props.direction;
        goal = heading < 0 ? at - mod(at - digit, 10) : at + mod(digit - at, 10);
      }

      if (Math.abs(currentPos - goal) < 0.0005 && Math.abs(currentVel) < 0.005) {
        stop();
        currentPos = goal;
        currentVel = 0;
        wheelEl.style.transform = wheelTransform(currentPos);
        return;
      }

      stop();
      const startOffset = currentPos - goal;
      const startVel = currentVel;
      const target = goal;
      const startTime = performance.now();

      const tick = (now: number) => {
        const elapsed = Math.max(0, (now - startTime) / 1000);
        const { offset, velocity } = evalSpring(startOffset, startVel, elapsed, duration);
        currentPos = target + offset;
        currentVel = velocity;

        if (wheelEl) {
          wheelEl.style.transform = wheelTransform(currentPos);
        }

        if (Math.abs(offset) < 0.0005 && Math.abs(velocity) < 0.005) {
          currentPos = target;
          currentVel = 0;
          if (wheelEl) {
            wheelEl.style.transform = wheelTransform(target);
          }
          rafId = 0;
          return;
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    },
  );

  return (
    <span
      ref={(el) => {
        slotEl = el;
      }}
      data-slot="animated-counter-digit"
      class="relative inline-grid overflow-hidden"
      style={{
        height: `${LINE}em`,
        'line-height': `${LINE}`,
        'mask-image': FADE,
        '-webkit-mask-image': FADE,
      }}
    >
      {/* Widest-face sizer keeps column width steady across non-tabular fonts */}
      <For each={FACES}>
        {(face) => (
          <span aria-hidden="true" class="invisible [grid-area:1/1]">
            {face}
          </span>
        )}
      </For>
      <span
        ref={(el) => {
          wheelEl = el;
          el.style.transform = wheelTransform(currentPos);
        }}
        class="absolute inset-x-0 top-0 will-change-transform"
      >
        <For each={WHEEL}>
          {(face) => (
            <span class="flex items-center justify-center" style={{ height: `${LINE}em` }}>
              {face}
            </span>
          )}
        </For>
      </span>
    </span>
  );
}

interface MarkColumnProps {
  char: string;
  reduced: boolean;
  fadeIn: boolean;
}

function MarkColumn(props: MarkColumnProps) {
  let el: HTMLSpanElement | undefined;

  onSettled(() => {
    if (!el || !props.fadeIn || props.reduced) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 220,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  });

  return (
    <span
      ref={(node) => {
        el = node;
      }}
      data-slot="animated-counter-mark"
      class="inline-block whitespace-pre"
    >
      {props.char}
    </span>
  );
}

export type AnimatedCounterProps = Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'children'> & {
  value: number;
  decimals?: number;
  duration?: number;
  padStart?: number;
  separator?: string;
  decimalSeparator?: string;
  grouping?: Grouping;
  prefix?: JSX.Element;
  suffix?: JSX.Element;
};

/**
 * Odometer-style animated counter ported to SolidJS 2 (inspired by rareui.com/components/animatedcounter).
 * Digits roll vertically through a soft-edged fade mask with damped spring physics and FLIP layout glides.
 */
export function AnimatedCounter(props: AnimatedCounterProps) {
  const rest = omit(
    props,
    'value',
    'decimals',
    'duration',
    'padStart',
    'separator',
    'decimalSeparator',
    'grouping',
    'prefix',
    'suffix',
    'class',
  );

  const reduced = useReducedMotion();

  const shape = createMemo(() =>
    measure(props.value, props.decimals ?? 0, props.padStart ?? 1, props.duration ?? 0.6),
  );

  const formatted = createMemo(() =>
    formatNumber(
      shape(),
      props.separator ?? ',',
      props.decimalSeparator ?? '.',
      props.grouping ?? 'western',
    ),
  );

  const cells = createMemo(() => toCells(formatted(), shape().width));
  const cellKeys = createMemo(() => cells().map((cell) => cell.key));
  const cellMap = createMemo(() => {
    const map = new Map<string, Cell>();
    for (const cell of cells()) {
      map.set(cell.key, cell);
    }
    return map;
  });

  const negative = createMemo(() => shape().amount < 0 && shape().scaled > 0);

  // Computed synchronously in a memo so every DigitColumn reads the exact heading on the same flush.
  let prevAmount = shape().amount;
  const direction = createMemo<number>((prevDir) => {
    const nextAmount = shape().amount;
    if (nextAmount === prevAmount) return prevDir ?? 1;
    const nextDir = nextAmount >= prevAmount ? 1 : -1;
    prevAmount = nextAmount;
    return nextDir;
  });

  // Snapshot initial faces at mount; places added later start at 0 and roll in.
  const initialSeeds = new Map<string, number>();
  for (const cell of cells()) {
    if (cell.kind === 'digit') {
      initialSeeds.set(cell.key, cell.digit);
    } else {
      initialSeeds.set(cell.key, 0);
    }
  }
  let mounted = false;
  onSettled(() => {
    mounted = true;
  });

  // Smooth horizontal FLIP glide for prefix, suffix, and surviving columns when length changes.
  let rootEl: HTMLSpanElement | undefined;
  const lastRects = new Map<string, number>();

  createEffect(
    () => ({
      keys: cellKeys(),
      neg: negative(),
      reduced: reduced(),
      pace: shape().pace,
    }),
    ({ reduced: isReduced, pace }) => {
      if (!rootEl) return;
      const items = rootEl.querySelectorAll<HTMLElement>('[data-flip-key]');
      const nextRects = new Map<string, number>();

      for (const el of items) {
        const key = el.dataset.flipKey;
        if (!key) continue;
        const left = el.getBoundingClientRect().left;
        nextRects.set(key, left);

        const prevLeft = lastRects.get(key);
        if (!isReduced && prevLeft !== undefined) {
          const dx = prevLeft - left;
          if (Math.abs(dx) > 0.5) {
            el.animate(
              [{ transform: `translate3d(${dx}px, 0, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
              {
                duration: Math.round(pace * 650),
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              },
            );
          }
        }
      }

      lastRects.clear();
      for (const [k, v] of nextRects) {
        lastRects.set(k, v);
      }
    },
  );

  return (
    <span
      {...rest}
      ref={(el) => {
        rootEl = el;
      }}
      data-slot="animated-counter"
      class={['inline-flex items-center tabular-nums', props.class]}
    >
      <Show when={props.prefix != null}>
        <span data-flip-key="prefix" class="inline-block whitespace-pre">
          {props.prefix}
        </span>
      </Show>

      <span class="sr-only">
        {negative() ? '-' : ''}
        {formatted()}
      </span>

      <span aria-hidden="true" class="inline-flex items-center select-none">
        <Show when={negative()}>
          <span data-flip-key="neg" class="inline-block">
            -
          </span>
        </Show>

        <For each={cellKeys()}>
          {(key) => {
            const cell = () => cellMap().get(key);
            const isEntering = mounted && !initialSeeds.has(key);
            return (
              <span data-flip-key={key} class="inline-flex items-center">
                <Show
                  when={cell()?.kind === 'digit'}
                  fallback={
                    <MarkColumn
                      char={
                        cell()?.kind === 'mark'
                          ? (cell() as Extract<Cell, { kind: 'mark' }>).char
                          : ''
                      }
                      reduced={reduced()}
                      fadeIn={isEntering}
                    />
                  }
                >
                  <DigitColumn
                    digit={
                      cell()?.kind === 'digit'
                        ? (cell() as Extract<Cell, { kind: 'digit' }>).digit
                        : 0
                    }
                    initialDigit={initialSeeds.get(key) ?? 0}
                    direction={direction()}
                    duration={shape().pace}
                    reduced={reduced()}
                    fadeIn={isEntering}
                  />
                </Show>
              </span>
            );
          }}
        </For>
      </span>

      <Show when={props.suffix != null}>
        <span data-flip-key="suffix" class="inline-block whitespace-pre">
          {props.suffix}
        </span>
      </Show>
    </span>
  );
}

export default AnimatedCounter;
