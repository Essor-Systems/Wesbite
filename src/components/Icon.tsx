import { Dynamic } from '@solidjs/web';
import type { LucideIcon } from '@lucide/solid';
import * as stylex from '@stylexjs/stylex';
import { base } from '~/styles/base.stylex';

/**
 * A Lucide icon with the site's defaults. Icons are decorative unless given a `label`, which
 * makes them an image with that accessible name.
 */
export function Icon(props: { of: LucideIcon; size?: number; label?: string }) {
  return (
    <Dynamic
      component={props.of}
      {...stylex.attrs(base.element, base.icon)}
      size={props.size ?? 16}
      strokeWidth={1.5}
      role={props.label ? 'img' : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : 'true'}
    />
  );
}
