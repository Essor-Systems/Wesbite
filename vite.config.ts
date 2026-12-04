import path from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    solid({
      include: /\.[jt]sx$/,
      exclude: /src\/scene\/.*\.[jt]sx$/,
    }),
    react({
      include: /src\/scene\/.*\.[jt]sx$/,
    }),
    tailwindcss(),
    // When Alchemy runs Vite, it injects its own resource-aware Cloudflare plugin.
    process.env.ALCHEMY_CLOUDFLARE_VITE_INJECTED === '1' ? null : cloudflare(),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: {
            reconciliation: path.resolve(import.meta.dirname, 'reconciliation/index.html'),
          },
        },
      },
    },
  },
  resolve: {
    dedupe: ['solid-js', '@solidjs/web', 'react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'solid-js',
      '@solidjs/web',
      'react',
      'react-dom',
      'three',
      '@react-three/fiber',
      'effect',
    ],
    exclude: ['@ui-sdk/core', '@ui-sdk/solid'],
  },
});
