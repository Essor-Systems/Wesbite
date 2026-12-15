import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';
import * as Redacted from 'effect/Redacted';

export default Alchemy.Stack(
  'essor',
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const site = yield* Cloudflare.Website.Vite('site', {
      main: './src/worker.ts',
      compatibility: { date: '2026-11-24', flags: ['nodejs_compat'] },
      observability: {
        enabled: true,
        traces: { enabled: true },
      },
      assets: {
        htmlHandling: 'drop-trailing-slash',
        notFoundHandling: 'none',
        runWorkerFirst: ['/', '/api/*'],
      },
      env: {
        CONTACT_FROM_EMAIL: 'site@essorsystems.com',
        RESEND_API_KEY: Config.Redacted('RESEND_API_KEY').pipe(
          Config.withDefault(Redacted.make('')),
        ),
      },
    });
    return { url: site.url };
  }),
);
