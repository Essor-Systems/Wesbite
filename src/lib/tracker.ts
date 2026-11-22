/**
 * Measurement for the home page A/B test. It reports page views, link clicks, scroll depth,
 * active time and which form fields were used (never what was typed) to /api/events.
 * Browser only; `startTracking` returns a function that stops it and sends what is left.
 */
import type { Variant } from '~/shared/experiment';
import { SCROLL_MARKS, type ScrollMark, type TrackedEvent } from '~/shared/tracking';
import { hidden, hide, interact, tick, visible, type Presence } from './engagement';

const ENDPOINT = '/api/events';
const BATCH_SIZE = 40;
const FLUSH_INTERVAL_MS = 30_000;
const MAX_VALUE = 3_600_000;
const INTERACTIONS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const;

export function startTracking(visitId: string, variant: Variant): () => void {
  const queue: TrackedEvent[] = [];
  const cleanups: Array<() => void> = [];
  const listen = <K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    handler: (event: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  const send = (unloading: boolean) => {
    while (queue.length > 0) {
      const body = JSON.stringify({ visitId, variant, events: queue.splice(0, BATCH_SIZE) });
      const beaconSent =
        unloading &&
        navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' }));
      if (!beaconSent) {
        fetch(ENDPOINT, {
          method: 'POST',
          body,
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          keepalive: true,
        }).catch(() => {});
      }
    }
  };

  // The event's type decides which fields it must have, and the server limits a target's length.
  const track = (event: TrackedEvent) => {
    queue.push('target' in event ? { ...event, target: event.target.slice(0, 200) } : event);
    if (queue.length >= BATCH_SIZE) send(false);
  };

  let referrer = 'direct';
  try {
    if (document.referrer) referrer = new URL(document.referrer).hostname;
  } catch {}
  track({ type: 'page_view', target: referrer, value: Math.round(window.innerWidth) });

  // Active time: the page is visible and the visitor interacted within the last minute. The
  // state machine decides what to credit; this only reports it.
  let presence: Presence =
    document.visibilityState === 'visible' ? visible(performance.now()) : hidden;
  const advance = (step: { presence: Presence; credit: number }) => {
    presence = step.presence;
    if (step.credit > 0) track({ type: 'engagement', value: Math.min(step.credit, MAX_VALUE) });
  };
  const countActiveTime = () => advance(tick(presence, performance.now()));
  const markActive = () => advance(interact(presence, performance.now()));
  for (const type of INTERACTIONS) {
    window.addEventListener(type, markActive, { passive: true, capture: true });
    cleanups.push(() => window.removeEventListener(type, markActive, { capture: true }));
  }

  const leave = () => {
    advance(hide(presence, performance.now()));
    send(true);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') leave();
    else presence = visible(performance.now());
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
  listen(window, 'pagehide', leave);
  const interval = setInterval(() => {
    countActiveTime();
    send(false);
  }, FLUSH_INTERVAL_MS);
  cleanups.push(() => clearInterval(interval));

  const onClick = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    const url = new URL(link.href, location.href);
    track({
      type: 'navigate',
      target:
        url.origin === location.origin
          ? `${url.pathname}${url.hash}`
          : url.protocol === 'mailto:'
            ? 'mailto'
            : url.host,
    });
  };
  document.addEventListener('click', onClick, { capture: true });
  cleanups.push(() => document.removeEventListener('click', onClick, { capture: true }));

  // Field names only: the log never contains what visitors type.
  const form = document.querySelector<HTMLFormElement>('#contact form');
  if (form) {
    let started = false;
    const changed = new Set<string>();
    const fieldName = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
        ? target.name
        : '';
    const onFocusIn = (event: FocusEvent) => {
      const name = fieldName(event.target);
      if (!name || name === 'website' || started) return;
      started = true;
      track({ type: 'form_start', target: name });
    };
    const onChange = (event: Event) => {
      const name = fieldName(event.target);
      if (!name || name === 'website' || changed.has(name)) return;
      changed.add(name);
      track({ type: 'form_field', target: name });
    };
    const onSubmit = () => {
      countActiveTime();
      track({ type: 'form_attempt' });
      send(true);
    };
    form.addEventListener('focusin', onFocusIn);
    form.addEventListener('change', onChange);
    form.addEventListener('submit', onSubmit);
    cleanups.push(() => {
      form.removeEventListener('focusin', onFocusIn);
      form.removeEventListener('change', onChange);
      form.removeEventListener('submit', onSubmit);
    });
  }

  let deepest: ScrollMark | 0 = 0;
  let scheduled = false;
  listen(
    window,
    'scroll',
    () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const page = document.documentElement;
        const depth = ((scrollY + innerHeight) / page.scrollHeight) * 100;
        for (const mark of SCROLL_MARKS) {
          if (depth >= mark - 1 && deepest < mark) {
            deepest = mark;
            track({ type: 'scroll_depth', value: mark });
          }
        }
      });
    },
    { passive: true },
  );

  return () => {
    leave();
    for (const cleanup of cleanups) cleanup();
  };
}
