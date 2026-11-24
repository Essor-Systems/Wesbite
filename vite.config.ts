import { cloudflare } from '@cloudflare/vite-plugin';
import solid from '@solidjs/vite-plugin';
import stylex from '@stylexjs/unplugin';
import { tanstackStart } from '@tanstack/solid-start/plugin/vite';
import { defineConfig } from 'vite';

// Workers Builds names the branch it builds in WORKERS_CI_BRANCH. The `preview` branch deploys the
// preview Worker, so its build uses the `preview` environment of wrangler.jsonc whatever build
// command the dashboard has. `bun run build:preview` sets the same variable by hand.
if (process.env.WORKERS_CI_BRANCH === 'preview') process.env.CLOUDFLARE_ENV ??= 'preview';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    // StyleX compiles first, so Solid's JSX transform sees the generated class names.
    stylex.vite({ useCSSLayers: true, runtimeInjection: false }),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    // TanStack Start must come before the Solid plugin.
    tanstackStart(),
    solid({ ssr: true }),
  ],
});
