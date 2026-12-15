// Shared zone configuration. CI deploys Worker code with a separate credential.
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import * as Effect from 'effect/Effect';
import { DOMAIN, ZONE_ID } from './constants';
import { DNS_RECORDS, RESEND_RECORDS } from './dns-records';

export default Alchemy.Stack(
	'essor-platform',
	{
		providers: Cloudflare.providers(),
		state: Cloudflare.state(),
	},
	Effect.gen(function* () {
		// DNS
		for (const { id, ...record } of DNS_RECORDS) {
			yield* Cloudflare.DNS.Record(id, { zoneId: ZONE_ID, ...record });
		}
		for (const { id, ...record } of RESEND_RECORDS) {
			yield* Cloudflare.DNS.Record(id, { zoneId: ZONE_ID, ...record }).pipe(
				Alchemy.AdoptPolicy.adopt(true),
			);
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

		// Zero Trust identity providers kept for account / stealth Cloudflare Access policies.
		yield* Cloudflare.Access.IdentityProvider('login-code', {
			name: 'One-time PIN',
			type: 'onetimepin',
		});
		yield* Cloudflare.Access.IdentityProvider('account-members', {
			name: 'Cloudflare account members',
			type: 'cloudflare',
		});

		return {
			zoneId: zone.zoneId,
		};
	}),
);
