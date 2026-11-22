import { describe, expect, test } from 'bun:test';
import { Effect, Option } from 'effect';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import {
  isAdminEmail,
  loginState,
  normalizeTeamDomain,
  verifyAccessToken,
  type AccessConfig,
} from '~/server/access.server';

const issuer = 'https://essorsystems.cloudflareaccess.com';
const audience = 'test-aud-tag';

const trusted = await generateKeyPair('RS256');
const stranger = await generateKeyPair('RS256');
const publicJwk = { ...(await exportJWK(trusted.publicKey)), kid: 'k1', alg: 'RS256' };
const config: AccessConfig = {
  issuer,
  audience,
  keys: createLocalJWKSet({ keys: [publicJwk] }),
};

function token(
  claims: Record<string, unknown>,
  options: { key?: CryptoKey; iss?: string; aud?: string; expiresIn?: string } = {},
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(options.iss ?? issuer)
    .setAudience(options.aud ?? audience)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '1h')
    .sign(options.key ?? trusted.privateKey);
}

const verify = (jwt: string | null) => Effect.runPromise(verifyAccessToken(jwt, config));

describe('Cloudflare Access verification', () => {
  test('accepts a valid token for an @essorsystems.com account', async () => {
    const result = await verify(await token({ email: 'Oscar@EssorSystems.com' }));
    expect(Option.getOrNull(result)).toEqual({ email: 'oscar@essorsystems.com' });
  });

  test('rejects accounts outside the domain, even when Access signed them', async () => {
    for (const email of [
      'someone@gmail.com',
      'x@essorsystems.com.evil.fr',
      'a@b@essorsystems.com',
    ]) {
      expect(Option.isNone(await verify(await token({ email })))).toBe(true);
    }
    expect(Option.isNone(await verify(await token({})))).toBe(true);
  });

  test('rejects tokens with the wrong key, issuer, audience, or expiry', async () => {
    const email = 'oscar@essorsystems.com';
    const forged = [
      await token({ email }, { key: stranger.privateKey }),
      await token({ email }, { iss: 'https://other-team.cloudflareaccess.com' }),
      await token({ email }, { aud: 'another-application' }),
      await token({ email }, { expiresIn: '-1m' }),
    ];
    for (const jwt of forged) expect(Option.isNone(await verify(jwt))).toBe(true);
  });

  test('rejects missing tokens, garbage, and missing configuration', async () => {
    expect(Option.isNone(await verify(null))).toBe(true);
    expect(Option.isNone(await verify('not.a.jwt'))).toBe(true);
    const valid = await token({ email: 'oscar@essorsystems.com' });
    expect(Option.isNone(await Effect.runPromise(verifyAccessToken(valid, undefined)))).toBe(true);
  });

  test('rejects unsigned tokens', async () => {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode({ alg: 'none' })}.${encode({
      email: 'oscar@essorsystems.com',
      iss: issuer,
      aud: audience,
      exp: now + 3600,
    })}.`;
    expect(Option.isNone(await verify(unsigned))).toBe(true);
  });

  test('normalizes the team domain and checks addresses strictly', () => {
    expect(normalizeTeamDomain('essorsystems.cloudflareaccess.com/')).toBe(issuer);
    expect(normalizeTeamDomain(' https://essorsystems.cloudflareaccess.com ')).toBe(issuer);
    expect(normalizeTeamDomain('')).toBeUndefined();
    expect(isAdminEmail('oscar@essorsystems.com')).toBe(true);
    expect(isAdminEmail('@essorsystems.com')).toBe(false);
    expect(isAdminEmail('oscar@sub.essorsystems.com')).toBe(false);
  });
});

describe('Cloudflare account member sign-in', () => {
  const MEMBER_IDP = 'members-idp-id';
  const member = (identity: (token: string) => Promise<unknown>) =>
    ({ ...config, memberIdp: MEMBER_IDP, identity }) satisfies AccessConfig;
  const check = (jwt: string, withConfig: AccessConfig) =>
    Effect.runPromise(verifyAccessToken(jwt, withConfig));

  test('accepts any address that signed in with the members-only login', async () => {
    const jwt = await token({ email: 'Founder@Gmail.com' });
    const result = await check(
      jwt,
      member(async (received) => {
        expect(received).toBe(jwt);
        return { email: 'founder@gmail.com', idp: { id: MEMBER_IDP, type: 'cloudflare' } };
      }),
    );
    expect(Option.getOrNull(result)).toEqual({ email: 'founder@gmail.com' });
  });

  test('rejects other login methods, mismatched identities, and failed lookups', async () => {
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['otp@gmail.com', async () => ({ email: 'otp@gmail.com', idp: { id: 'otp-idp' } })],
      ['swap@gmail.com', async () => ({ email: 'other@gmail.com', idp: { id: MEMBER_IDP } })],
      ['broken@gmail.com', async () => ({ email: 'broken@gmail.com' })],
      ['down@gmail.com', () => Promise.reject(new Error('Access unavailable'))],
    ];
    for (const [email, identity] of cases) {
      expect(Option.isNone(await check(await token({ email }), member(identity)))).toBe(true);
    }
  });

  test('does not look up identities when the member login is not configured', async () => {
    let lookups = 0;
    const identity = async () => {
      lookups++;
      return { email: 'nobody@gmail.com', idp: { id: MEMBER_IDP } };
    };
    const jwt = await token({ email: 'nobody@gmail.com' });
    expect(Option.isNone(await check(jwt, { ...config, identity }))).toBe(true);
    expect(lookups).toBe(0);
  });

  test('looks up each token once, but still verifies its signature every time', async () => {
    let lookups = 0;
    const withLookups = member(async () => {
      lookups++;
      return { email: 'cached@gmail.com', idp: { id: MEMBER_IDP } };
    });
    const jwt = await token({ email: 'cached@gmail.com' });
    expect(Option.isSome(await check(jwt, withLookups))).toBe(true);
    expect(Option.isSome(await check(jwt, withLookups))).toBe(true);
    expect(lookups).toBe(1);
    const forged = await token({ email: 'cached@gmail.com' }, { key: stranger.privateKey });
    expect(Option.isNone(await check(forged, withLookups))).toBe(true);
  });

  test('skips the lookup for @essorsystems.com addresses', async () => {
    const result = await check(
      await token({ email: 'team@essorsystems.com' }),
      member(() => Promise.reject(new Error('should not be called'))),
    );
    expect(Option.isSome(result)).toBe(true);
  });
});

describe('admin sign-in page state', () => {
  const site = new URL('https://essorsystems.com');
  const request = (url: string, headers: Record<string, string> = {}) =>
    new Request(url, { headers });

  test('offers the public sign-in link away from the public domain', () => {
    expect(loginState(request('http://localhost:4321/admin/login'), site)).toBe('elsewhere');
  });

  test('says Access is missing when the request did not come through it', () => {
    expect(loginState(request('https://essorsystems.com/admin/login'), site)).toBe(
      'access-missing',
    );
    expect(
      loginState(
        request('https://essorsystems.com/admin/login', { cookie: 'x_CF_Authorization=1' }),
        site,
      ),
    ).toBe('access-missing');
  });

  test('offers to switch accounts only after Access let the request through', () => {
    const url = 'https://essorsystems.com/admin/login';
    expect(loginState(request(url, { 'cf-access-jwt-assertion': 'token' }), site)).toBe(
      'unverified',
    );
    expect(loginState(request(url, { cookie: 'a=1; CF_Authorization=token' }), site)).toBe(
      'unverified',
    );
  });
});
