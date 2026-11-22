import { Context, Effect, Layer } from 'effect';

/**
 * Runs work after the response is sent. On Cloudflare Workers the request would otherwise cancel
 * it, so the live layer registers it with `waitUntil`. Failures are logged and never reach the
 * visitor.
 */
export class Background extends Context.Service<
  Background,
  { run(work: Effect.Effect<unknown, unknown>): Effect.Effect<void> }
>()('essor/Background') {
  static readonly layer = (waitUntil: (promise: Promise<unknown>) => void) =>
    Layer.succeed(
      Background,
      Background.of({
        run: (work) =>
          Effect.sync(() =>
            waitUntil(
              Effect.runPromise(
                work.pipe(
                  Effect.catchCause((cause) => Effect.logError('Background work failed', cause)),
                ),
              ),
            ),
          ),
      }),
    );
}
