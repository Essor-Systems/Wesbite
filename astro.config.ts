import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import stylex from '@stylexjs/unplugin';

export default defineConfig({
  site: 'https://essorsystems.com',
  // The site uses neither Astro sessions nor image transforms, so no KV or Images binding is needed.
  adapter: cloudflare({ imageService: 'passthrough' }),
  session: false,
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
