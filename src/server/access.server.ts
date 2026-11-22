import { Context, Effect, Layer, Option, Schema } from 'effect';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { ADMIN_DOMAIN, type AdminIdentity, type LoginState } from '~/shared/admin';

/** Cloudflare Access adds this header to every request it lets through. */
export const ACCESS_JWT_HEADER = 'cf-access-jwt-assertion';

/** The verified email address behind a token. */
export type Admin = { email: string };

declare const verified: unique symbol;

/**
 * An admin whose Cloudflare Access token was checked. Nothing else produces one, so a function
 * that takes a `VerifiedAdmin` (or an effect that needs `AdminSession`) cannot be reached by
 * anyone who skipped the check.
 */
export type VerifiedAdmin = AdminIdentity & { readonly [verified]: true };

/**
 * Vouches for an identity. Only this module calls it after a successful check, and the test
 * harness calls it to act as an admin.
 */
export const trustAdmin = (identity: AdminIdentity): VerifiedAdmin => identity as VerifiedAdmin;

/**
 * The signed-in admin, provided by `runAsAdmin` and required by every effect that reads or changes
 * admin data. Running such an effect with `runServer` is a compile error.
 */
export class AdminSession extends Context.Service<AdminSession, VerifiedAdmin>()(
  'essor/AdminSession',
) {}

/** Fetches the full Access identity for a token. Replaced in tests. */
export type IdentityFetcher = (token: string) => Promise<unknown>;

/**
 * The "Cloudflare account members" login method, which only accepts members of the Essor Systems
 * Cloudflare account. People who sign in with it may use any address. The login method and the way
 * to look up an identity come together: without both there is no member login.
 */
export interface MemberLogin {
  idp: string;
  identity: IdentityFetcher;
}

export interface AccessConfig {
  /** For example `https://essorsystems.cloudflareaccess.com`. */
  issuer: string;
  /** The Application Audience (AUD) tag of the Access application. */
  audience: string;
  keys: JWTVerifyGetKey;
  members?: MemberLogin | undefined;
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
export function accessConfig(
  teamDomain: string | undefined,
  audience: string | undefined,
  memberIdp?: string | undefined,
) {
  const issuer = teamDomain ? normalizeTeamDomain(teamDomain) : undefined;
  const aud = audience?.trim();
  if (!issuer || !aud) return undefined;
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    keySets.set(issuer, keys);
  }
  const idp = memberIdp?.trim();
  return {
    issuer,
    audience: aud,
    keys,
    members: idp ? { idp, identity: (token) => fetchIdentity(issuer, token) } : undefined,
  } satisfies AccessConfig;
}

/** Access returns the login method and full identity for a token from the team domain. */
async function fetchIdentity(issuer: string, token: string) {
  const response = await fetch(new URL('/cdn-cgi/access/get-identity', issuer), {
    headers: { cookie: `CF_Authorization=${token}` },
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Access identity request failed: ${response.status}`);
  return response.json();
}

const Identity = Schema.Struct({
  email: Schema.String,
  idp: Schema.Struct({ id: Schema.String }),
});

// Identity lookups cost a request to Access, and every admin request checks the token.
// Results are kept per token until it expires.
const memberCache = new Map<string, { member: boolean; expires: number }>();
const MAX_CACHED_TOKENS = 200;

function isAccountMember(
  token: string,
  email: string,
  expires: number,
  members: MemberLogin | undefined,
) {
  return Effect.gen(function* () {
    if (!members) return false;
    const { idp, identity } = members;
    const key = `${idp} ${token}`;
    const cached = memberCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.member;
    const found = yield* Effect.tryPromise(() => identity(token)).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Identity)),
    );
    // The identity must be the one the token was issued for, from the members-only login.
    const member = found.idp.id === idp && found.email.toLowerCase() === email;
    if (memberCache.size >= MAX_CACHED_TOKENS) memberCache.clear();
    memberCache.set(key, { member, expires });
    return member;
  });
}

export function isAdminEmail(email: string) {
  const [local, domain, ...rest] = email.toLowerCase().split('@');
  return Boolean(local) && domain === ADMIN_DOMAIN && rest.length === 0;
}

/**
 * Checks the Cloudflare Access token: signature from the team's keys, issuer, audience and
 * expiry. Then the person must have an @essorsystems.com address, or have signed in with the
 * Cloudflare account members login. Any failure means no admin.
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
    if (!email) return Option.none<Admin>();
    if (isAdminEmail(email)) return Option.some<Admin>({ email });
    const expires = (payload.exp ?? 0) * 1000;
    const member = yield* isAccountMember(token, email, expires, config.members);
    return member ? Option.some<Admin>({ email }) : Option.none<Admin>();
  }).pipe(Effect.catch(() => Effect.succeed(Option.none<Admin>())));
}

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

export interface AccessSettings {
  teamDomain: string | undefined;
  audience: string | undefined;
  memberIdp: string | undefined;
  /**
   * Opens the dashboard without Access. Only honoured by `vite dev`: the caller passes false in
   * production builds, which drops this branch.
   */
  localAccess: boolean;
}

/** Works out who is signed in to /admin from the request's Cloudflare Access token. */
export class AdminAccess extends Context.Service<
  AdminAccess,
  { identify(request: Request): Effect.Effect<Option.Option<VerifiedAdmin>> }
>()('essor/AdminAccess') {
  static readonly layer = (settings: AccessSettings) => {
    const config = accessConfig(settings.teamDomain, settings.audience, settings.memberIdp);
    return Layer.succeed(
      AdminAccess,
      AdminAccess.of({
        identify: (request) =>
          settings.localAccess
            ? Effect.succeed(
                Option.some(trustAdmin({ email: 'développement local', source: 'local' })),
              )
            : verifyAccessToken(request.headers.get(ACCESS_JWT_HEADER), config).pipe(
                Effect.map(Option.map((admin) => trustAdmin({ ...admin, source: 'access' }))),
              ),
      }),
    );
  };
}
