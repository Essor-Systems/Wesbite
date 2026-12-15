// Run separately. The first deployment replaces the repository's working deploy secret.
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as GitHub from '@alchemy.run/github';
import * as Alchemy from 'alchemy';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { ACCOUNT_ID } from './constants';

export default Alchemy.Stack(
	'essor-credentials',
	{
		providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
		state: Cloudflare.state(),
	},
	Effect.gen(function* () {
		// Account-level permissions for the Worker deployment workflow.
		const deployToken = yield* Cloudflare.ApiToken.AccountApiToken('deploy-token', {
			name: 'github-actions-deploy',
			policies: [
				{
					effect: 'allow',
					permissionGroups: [
						'Workers Scripts Write',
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
	}),
);
