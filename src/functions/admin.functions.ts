import { createServerFn } from '@tanstack/solid-start';
import { getRequest } from '@tanstack/solid-start/server';
import { Option, Schema } from 'effect';
import { PERIOD_DAYS, type AdminIdentity, type LoginState } from '~/shared/admin';
import type { Report } from '~/shared/analytics';
import type { MessageInbox } from '~/shared/messages';
import { SITE_ORIGIN } from '~/shared/site';
import { AdminAccess, loginState } from '~/server/access.server';
import { Analytics } from '~/server/analytics.server';
import { Erasures, parsePersonQuery, type Erasure, type PersonData } from '~/server/erasure.server';
import { Messages } from '~/server/messages.server';
import { runServer } from '~/server/runtime.server';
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
  .handler(({ data }): Promise<Report> => {
    const since = data.days === 0 ? 0 : Date.now() - data.days * 24 * 60 * 60_000;
    return runServer(Analytics.use((analytics) => analytics.report({ since })));
  });

export const getMessages = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .handler((): Promise<MessageInbox> => runServer(Messages.use((messages) => messages.list())));

const PersonSearch = Schema.toStandardSchemaV1(Schema.Struct({ q: Schema.String }));

export type PersonSearchResult = { status: 'invalid' } | { status: 'found'; data: PersonData };

/** Shows what an erasure would delete, without deleting anything. */
export const searchPerson = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .validator(PersonSearch)
  .handler(async ({ data }): Promise<PersonSearchResult> => {
    const query = parsePersonQuery(data.q);
    if (!query) return { status: 'invalid' };
    return {
      status: 'found',
      data: await runServer(Erasures.use((erasures) => erasures.find(query))),
    };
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
    return runServer(Erasures.use((erasures) => erasures.erase(query, context.admin.email)));
  });

export const getErasures = createServerFn({ method: 'GET' })
  .middleware([requireAdmin])
  .handler((): Promise<Erasure[]> => runServer(Erasures.use((erasures) => erasures.history())));
