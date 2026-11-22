import { getCookie } from '@tanstack/solid-start/server';
import { isUuid, parseVariant, VARIANT_COOKIE, VISITOR_COOKIE } from '~/shared/experiment';

/** The version and browser a request came from, as remembered in the visitor's cookies. */
export function visitorContext() {
  const visitor = getCookie(VISITOR_COOKIE);
  return {
    variant: parseVariant(getCookie(VARIANT_COOKIE)) ?? ('video' as const),
    visitorId: isUuid(visitor) ? visitor : null,
  };
}
