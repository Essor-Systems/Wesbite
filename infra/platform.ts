/**
 * Everything around the site that changes rarely and needs broad permissions: the zone, DNS,
 * redirects, Zero Trust, and the credential GitHub Actions deploys with. A person applies it from
 * their own machine; CI never holds the permissions to change it.
 *
 *   bun run infra:plan     what would change
 *   bun run infra:deploy   apply it
 */
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as GitHub from '@alchemy.run/github';
import * as Alchemy from 'alchemy';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { ACCOUNT_ID, DOMAIN, ZONE_ID } from './constants';
import { DNS_RECORDS } from './dns-records';

export default Alchemy.Stack(
  'essor-platform',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    // DNS
    for (const { id, ...record } of DNS_RECORDS) {
      yield* Cloudflare.DNS.Record(id, { zoneId: ZONE_ID, ...record });
    }
    // www answers only to redirect to the apex, so its address is a placeholder behind the proxy.
    yield* Cloudflare.DNS.Record('a-www', {
      zoneId: ZONE_ID,
      type: 'A',
      name: `www.${DOMAIN}`,
      content: '192.0.2.1',
      proxied: true,
      ttl: 1,
    });

    // Redirects. This list owns the zone's whole redirect phase.
    // The zone is retained even if this declaration is removed.
    const zone = yield* Cloudflare.Zone.Zone('zone', { name: DOMAIN });
    yield* Cloudflare.Ruleset.Ruleset('redirects', {
      zone,
      phase: 'http_request_dynamic_redirect',
      rules: [
        {
          description: 'booking to the Google Calendar booking page',
          expression: `(http.host eq "booking.${DOMAIN}")`,
          action: 'redirect',
          actionParameters: {
            fromValue: {
              statusCode: 301,
              targetUrl: { value: 'https://calendar.app.google/KWN4UDddospZ2HDD9' },
              preserveQueryString: false,
            },
          },
        },
        {
          description: 'www to the apex',
          expression: `(http.host eq "www.${DOMAIN}")`,
          action: 'redirect',
          actionParameters: {
            fromValue: {
              statusCode: 301,
              targetUrl: { expression: `concat("https://${DOMAIN}", http.request.uri.path)` },
              preserveQueryString: true,
            },
          },
        },
      ],
    });

    // Zone settings that differ from, or must not drift to, Cloudflare's defaults.
    for (const [settingId, value] of [
      ['always_use_https', 'on'],
      ['automatic_https_rewrites', 'on'],
      ['opportunistic_encryption', 'on'],
      ['tls_1_3', 'on'],
    ] as const) {
      yield* Cloudflare.Zone.Setting(settingId, { zoneId: ZONE_ID, settingId, value });
    }

    // Zero Trust: who may open /admin.
    const loginCode = yield* Cloudflare.Access.IdentityProvider('login-code', {
      name: 'One-time PIN',
      type: 'onetimepin',
    });
    const accountMembers = yield* Cloudflare.Access.IdentityProvider('account-members', {
      name: 'Cloudflare account members',
      type: 'cloudflare',
    });
    const admin = yield* Cloudflare.Access.Application('admin', {
      type: 'self_hosted',
      name: 'Essor Systems admin',
      domain: `${DOMAIN}/admin`,
      sessionDuration: '24h',
      allowedIdps: [loginCode.identityProviderId, accountMembers.identityProviderId],
      appLauncherVisible: false,
      httpOnlyCookieAttribute: true,
      eagerRedirectCookieSetting: true,
      policies: [
        {
          name: 'Essor Systems staff',
          decision: 'allow',
          include: [{ emailDomain: DOMAIN }, { cloudflareAccountMember: ACCOUNT_ID }],
        },
      ],
    });

    // The credential GitHub Actions deploys with: the site's Worker and database, nothing else.
    const deployToken = yield* Cloudflare.ApiToken.AccountApiToken('deploy-token', {
      name: 'github-actions-deploy',
      policies: [
        {
          effect: 'allow',
          permissionGroups: [
            'Workers Scripts Write',
            'D1 Write',
            'Secrets Store Write',
            'Account Settings Read',
          ],
          resources: { [`com.cloudflare.api.account.${ACCOUNT_ID}`]: '*' },
        },
      ],
    });
    yield* GitHub.Secret('deploy-token-secret', {
      owner: 'Essor-Systems',
      repository: 'Wesbite',
      name: 'CLOUDFLARE_API_TOKEN',
      value: deployToken.value,
    });

    return {
      adminAudience: admin.aud,
      accountMembersIdp: accountMembers.identityProviderId,
    };
  }),
);
