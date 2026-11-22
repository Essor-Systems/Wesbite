import { createEffect } from 'solid-js';
import { startTracking } from '~/lib/tracker';
import type { Variant } from '~/shared/experiment';

/**
 * Measures one visit of the home page. Renders nothing; when the visit changes it flushes the
 * old one and starts the new one. Effects only run in the browser.
 */
export function Tracker(props: { visitId: string; variant: Variant }) {
  createEffect(
    () => [props.visitId, props.variant] as const,
    ([visitId, variant]) => startTracking(visitId, variant),
  );
  return null;
}
