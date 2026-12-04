import { createServerFn } from '@tanstack/solid-start';
import { getCookie, getRequest, setCookie, setResponseHeader } from '@tanstack/solid-start/server';
import { Effect, Schema } from 'effect';
import { emptyContactFields } from '~/shared/contact';
import {
  EXPERIMENT_COOKIE_MAX_AGE,
  parseVariant,
  resolveVisit,
  VARIANT_COOKIE,
  VARIANTS,
  VISITOR_COOKIE,
} from '~/shared/experiment';
import { Experiments } from '~/server/experiment.server';
import { runServer } from '~/server/runtime.server';

const LandingInput = Schema.toStandardSchemaV1(
  Schema.Struct({ preview: Schema.optional(Schema.String) }),
);

/**
 * Assigns the visitor a version of the home page (and a browser ID) and starts a visit. The
 * choice lives in two cookies kept for 13 months; the page is never cached, because it differs
 * from one visitor to the next. Disabled variants are skipped on both new visits and reloads,
 * while explicit `?variant=` links still render the requested version.
 */
export const startVisit = createServerFn({ method: 'GET' })
  .validator(LandingInput)
  .handler(async ({ data }) => {
    const enabledVariants = parseVariant(data.preview)
      ? VARIANTS
      : await runServer(
          Experiments.use((experiments) => experiments.enabled()).pipe(
            // Variant settings must never break the home page: fall back to all variants on error.
            Effect.catch((error) =>
              Effect.logError('Could not read variant settings', error).pipe(
                Effect.as([...VARIANTS]),
              ),
            ),
          ),
        );
    const { variant, visitorId, newVisitor } = resolveVisit({
      preview: data.preview,
      variantCookie: getCookie(VARIANT_COOKIE),
      visitorCookie: getCookie(VISITOR_COOKIE),
      enabledVariants,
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
