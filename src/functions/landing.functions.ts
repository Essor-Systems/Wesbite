import { createServerFn } from '@tanstack/solid-start';
import { getCookie, getRequest, setCookie, setResponseHeader } from '@tanstack/solid-start/server';
import { Schema } from 'effect';
import { emptyContactFields } from '~/shared/contact';
import {
  EXPERIMENT_COOKIE_MAX_AGE,
  resolveVisit,
  VARIANT_COOKIE,
  VISITOR_COOKIE,
} from '~/shared/experiment';

const LandingInput = Schema.toStandardSchemaV1(
  Schema.Struct({ preview: Schema.optional(Schema.String) }),
);

/**
 * Assigns the visitor a version of the home page (and a browser ID) and starts a visit. The
 * choice lives in two cookies kept for 13 months; the page is never cached, because it differs
 * from one visitor to the next.
 */
export const startVisit = createServerFn({ method: 'GET' })
  .validator(LandingInput)
  .handler(({ data }) => {
    const { variant, visitorId, newVisitor } = resolveVisit({
      preview: data.preview,
      variantCookie: getCookie(VARIANT_COOKIE),
      visitorCookie: getCookie(VISITOR_COOKIE),
    });
    const cookie = {
      path: '/',
      maxAge: EXPERIMENT_COOKIE_MAX_AGE,
      sameSite: 'lax',
      httpOnly: true,
      secure: new URL(getRequest().url).protocol === 'https:',
    } as const;
    setCookie(VARIANT_COOKIE, variant, cookie);
    if (newVisitor) setCookie(VISITOR_COOKIE, visitorId, cookie);
    setResponseHeader('Cache-Control', 'no-store');
    // A visit is one load of the page; the form keeps it so its outcome joins the visit's events.
    return { variant, visitId: crypto.randomUUID(), fields: emptyContactFields() };
  });
