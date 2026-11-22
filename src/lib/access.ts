import { Effect, Option } from 'effect';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/** Only addresses on this domain may open /admin. */
export const ADMIN_DOMAIN = 'essorsystems.com';
/** Cloudflare Access adds this header to every request it lets through. */
export const ACCESS_JWT_HEADER = 'cf-access-jwt-assertion';

export type Admin = { email: string };

export interface AccessConfig {
  /** For example `https://essorsystems.cloudflareaccess.com`. */
  issuer: string;
  /** The Application Audience (AUD) tag of the Access application. */
  audience: string;
  keys: JWTVerifyGetKey;
}

/** Accepts `team.cloudflareaccess.com` with or without the scheme and trailing slash. */
export function normalizeTeamDomain(teamDomain: string) {
  const host = teamDomain
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  return host ? `https://${host}` : undefined;
}

const keySets = new Map<string, JWTVerifyGetKey>();

/** Builds the verifier config, reusing the cached signing keys of the team. */
export function accessConfig(teamDomain: string | undefined, audience: string | undefined) {
  const issuer = teamDomain ? normalizeTeamDomain(teamDomain) : undefined;
  const aud = audience?.trim();
  if (!issuer || !aud) return undefined;
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    keySets.set(issuer, keys);
  }
  return { issuer, audience: aud, keys } satisfies AccessConfig;
}

export function isAdminEmail(email: string) {
  const [local, domain, ...rest] = email.toLowerCase().split('@');
  return Boolean(local) && domain === ADMIN_DOMAIN && rest.length === 0;
}

/**
 * Checks the Cloudflare Access token: signature from the team's keys, issuer, audience, expiry,
 * and an @essorsystems.com address. Any failure means no admin.
 */
export function verifyAccessToken(
  token: string | null | undefined,
  config: AccessConfig | undefined,
) {
  return Effect.gen(function* () {
    if (!token || !config) return Option.none<Admin>();
    const { payload } = yield* Effect.tryPromise(() =>
      jwtVerify(token, config.keys, {
        issuer: config.issuer,
        audience: config.audience,
        algorithms: ['RS256'],
      }),
    );
    const email = typeof payload['email'] === 'string' ? payload['email'].toLowerCase() : '';
    return isAdminEmail(email) ? Option.some<Admin>({ email }) : Option.none<Admin>();
  }).pipe(Effect.catch(() => Effect.succeed(Option.none<Admin>())));
}

export type LoginState = 'elsewhere' | 'access-missing' | 'unverified';

/**
 * What the sign-in page can offer. Access sits only in front of the public domain, and only
 * requests it let through carry its token header or `CF_Authorization` cookie. Its logout path,
 * used to switch accounts, exists only then.
 */
export function loginState(request: Request, site: URL): LoginState {
  if (new URL(request.url).origin !== site.origin) return 'elsewhere';
  const cookies = request.headers.get('cookie') ?? '';
  const fromAccess =
    request.headers.has(ACCESS_JWT_HEADER) || /(?:^|;\s*)CF_Authorization=/.test(cookies);
  return fromAccess ? 'unverified' : 'access-missing';
}
