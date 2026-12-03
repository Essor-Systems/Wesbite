import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import * as Effect from 'effect/Effect';

export default Alchemy.Stack(
  'essor',
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const database = yield* Cloudflare.D1.Database('database', {
      name: 'essor-trial',
      migrations: './migrations',
    });
    const site = yield* Cloudflare.Website.Vite('site', {
      main: './src/worker.ts',
      compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
      crons: ['*/15 * * * *'],
      env: {
        DB: database,
        CF_ACCESS_TEAM_DOMAIN: 'malix-labs.cloudflareaccess.com',
        CONTACT_FROM_EMAIL: 'site@essorsystems.com',
      },
    });
    return { url: site.url };
  }),
);
