import { getSecret } from 'astro:env/server';
import { Effect, Option } from 'effect';
import { ACCESS_JWT_HEADER, accessConfig, verifyAccessToken, type Admin } from './access';

export type AdminIdentity = Admin & { source: 'access' | 'local' };

/**
 * Returns the signed-in admin. In production this is only the Cloudflare Access token, for an
 * @essorsystems.com address or a member of the Cloudflare account.
 * `ADMIN_LOCAL_ACCESS=true` in `.dev.vars` opens the dashboard without Access, but only in
 * `astro dev`: production builds remove this branch entirely.
 */
export async function currentAdmin(request: Request): Promise<Option.Option<AdminIdentity>> {
  if (import.meta.env.DEV && getSecret('ADMIN_LOCAL_ACCESS') === 'true') {
    return Option.some({ email: 'développement local', source: 'local' });
  }
  const config = accessConfig(
    getSecret('CF_ACCESS_TEAM_DOMAIN'),
    getSecret('CF_ACCESS_AUD'),
    getSecret('CF_ACCESS_MEMBER_IDP'),
  );
  const admin = await Effect.runPromise(
    verifyAccessToken(request.headers.get(ACCESS_JWT_HEADER), config),
  );
  return Option.map(admin, (found) => ({ ...found, source: 'access' as const }));
}

/** Shown when a request reaches /admin without a valid Access token. */
export const LOGIN_PATH = '/admin/login';

/** The RGPD erasure page. */
export const ERASURE_PATH = '/admin/donnees';

/** The only admin pages that accept a form post. */
export const ADMIN_FORM_PATHS: ReadonlySet<string> = new Set([ERASURE_PATH]);

/** Cloudflare Access serves this path on every domain it protects. */
export const ACCESS_LOGOUT_PATH = '/cdn-cgi/access/logout';
