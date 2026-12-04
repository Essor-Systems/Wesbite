import { createServerFn } from '@tanstack/solid-start';
import { getRequest } from '@tanstack/solid-start/server';
import { Effect, Option, Schema } from 'effect';
import { PERIOD_DAYS, type AdminIdentity, type LoginState } from '~/shared/admin';
import type { Report } from '~/shared/analytics';
import { VARIANTS, type VariantSetting } from '~/shared/experiment';
import type { MessageInbox } from '~/shared/messages';
import { SITE_ORIGIN } from '~/shared/site';
import { AdminAccess, loginState } from '~/server/access.server';
import { Analytics } from '~/server/analytics.server';
import { Erasures, parsePersonQuery, type Erasure, type PersonData } from '~/server/erasure.server';
import { Experiments } from '~/server/experiment.server';
import { Messages } from '~/server/messages.server';
import { runAsAdmin, runServer } from '~/server/runtime.server';
import { requireAdmin } from './admin-middleware';

/** Who is signed in, or nobody. Public: route guards and the sign-in page use it. */
export const getAdmin = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AdminIdentity | null> =>
    Option.getOrNull(await runServer(AdminAccess.use((access) => access.identify(getRequest())))),
);

export interface LoginPage {
  state: LoginState;
  /** The public host, such as `essorsystems.com`, which Access protects. */
  host: string;
  adminUrl: string;
  dev: boolean;
}

/** What the sign-in page can offer. It reads no data. */
export const getLoginPage = createServerFn({ method: 'GET' }).handler((): LoginPage => {
  const request = getRequest();
  const site = new URL(SITE_ORIGIN);
  return {
    state: loginState(request, site),
    host: site.host,
    adminUrl: new URL('/admin', site).href,
    dev: import.meta.env.DEV,
  };
});

const Period = Schema.toStandardSchemaV1(Schema.Struct({ days: Schema.Literals(PERIOD_DAYS) }));

export const getReport = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .validator(Period)
  .handler(({ data, context }): Promise<Report> => {
    const since = data.days === 0 ? 0 : Date.now() - data.days * 24 * 60 * 60_000;
    return runAsAdmin(
      context.admin,
      Analytics.use((analytics) => analytics.report({ since })),
    );
  });

export const getVariants = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .handler(({ context }): Promise<VariantSetting[]> =>
    runAsAdmin(
      context.admin,
      Experiments.use((experiments) => experiments.list()),
    ),
  );

const VariantToggle = Schema.toStandardSchemaV1(
  Schema.Struct({ variant: Schema.Literals(VARIANTS), enabled: Schema.Boolean }),
);

export type ToggleVariantResult =
  | { status: 'updated'; variants: VariantSetting[] }
  | { status: 'last-enabled' };

/** Enables or disables a variant for random assignment, keeping at least one active. */
export const setVariantEnabled = createServerFn({ method: 'POST' })
  .middleware([requireAdmin])
  .validator(VariantToggle)
  .handler(({ data, context }): Promise<ToggleVariantResult> =>
    runAsAdmin(
      context.admin,
      Experiments.use((experiments) => experiments.setEnabled(data)).pipe(
        Effect.map((variants): ToggleVariantResult => ({ status: 'updated', variants })),
        Effect.catchTag('LastEnabledVariant', () =>
          Effect.succeed<ToggleVariantResult>({ status: 'last-enabled' }),
        ),
      ),
    ),
  );

export const getMessages = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .handler(({ context }): Promise<MessageInbox> =>
    runAsAdmin(
      context.admin,
      Messages.use((messages) => messages.list()),
    ),
  );

const PersonSearch = Schema.toStandardSchemaV1(Schema.Struct({ q: Schema.String }));

/** `empty` means the query was valid but the site stores nothing about that person. */
export type PersonSearchResult =
  | { status: 'invalid' }
  | { status: 'empty' }
  | { status: 'found'; data: PersonData };

/** Shows what an erasure would delete, without deleting anything. */
export const searchPerson = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .validator(PersonSearch)
  .handler(async ({ data, context }): Promise<PersonSearchResult> => {
    const query = parsePersonQuery(data.q);
    if (!query) return { status: 'invalid' };
    const found = await runAsAdmin(
      context.admin,
      Erasures.use((erasures) => erasures.find(query)),
    );
    return found.messages.length === 0 && found.events === 0
      ? { status: 'empty' }
      : { status: 'found', data: found };
  });

const EraseRequest = Schema.toStandardSchemaV1(
  Schema.Struct({ q: Schema.String, confirm: Schema.Literal(true) }),
);

/** Deletes everything stored about one person, and records that the request was handled. */
export const erasePerson = createServerFn({ method: 'POST' })
  .middleware([requireAdmin])
  .validator(EraseRequest)
  .handler(async ({ data, context }): Promise<Erasure> => {
    const query = parsePersonQuery(data.q);
    if (!query) throw new Error('Invalid person');
    return runAsAdmin(
      context.admin,
      Erasures.use((erasures) => erasures.erase(query)),
    );
  });

export const getErasures = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .handler(({ context }): Promise<Erasure[]> =>
    runAsAdmin(
      context.admin,
      Erasures.use((erasures) => erasures.history()),
    ),
  );
