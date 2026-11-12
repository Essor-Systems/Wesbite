import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import stylex from '@stylexjs/unplugin';

export default defineConfig({
  site: 'https://essorsystems.com',
  adapter: node({ mode: 'standalone' }),
  // The contact handler validates Origin, including HTTPS behind a reverse proxy.
  security: {
    checkOrigin: false,
    allowedDomains: [
      { hostname: 'essorsystems.com' },
      { hostname: 'www.essorsystems.com' },
      { hostname: 'localhost' },
      { hostname: '127.0.0.1' },
    ],
  },
  devToolbar: { enabled: false },
  vite: { plugins: [stylex.vite({ useCSSLayers: true, runtimeInjection: false })] },
});
