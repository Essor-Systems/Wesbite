import { cloudflare } from '@cloudflare/vite-plugin';
import solid from '@solidjs/vite-plugin';
import stylex from '@stylexjs/unplugin';
import { tanstackStart } from '@tanstack/solid-start/plugin/vite';
import { defineConfig } from 'vite';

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
