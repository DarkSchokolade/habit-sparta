import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function normalizeBasePath(raw?: string): string {
  const trimmed = (raw ?? '/habit-sparta/').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const basePath = normalizeBasePath(process.env.VITE_BASE_PATH ?? env.VITE_BASE_PATH);
  const appEnv = process.env.VITE_APP_ENV ?? env.VITE_APP_ENV ?? 'production';
  const isDevDeploy = appEnv === 'dev';
  const devSubpathDenylist = new RegExp(`^${escapeRegExp(basePath)}dev(/|$)`);

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      ...(!isDevDeploy
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'favicon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'maskable-icon-512x512.png',
              ],
              manifest: {
                name: 'Habit Sparta',
                short_name: 'Habit Sparta',
                description:
                  'Minimalist dark-mode habit tracker with streaks, milestones, and consistency heatmaps.',
                theme_color: '#09090B',
                background_color: '#09090B',
                display: 'standalone',
                orientation: 'portrait',
                start_url: basePath,
                scope: basePath,
                icons: [
                  {
                    src: `${basePath}pwa-192x192.png`,
                    sizes: '192x192',
                    type: 'image/png',
                  },
                  {
                    src: `${basePath}pwa-512x512.png`,
                    sizes: '512x512',
                    type: 'image/png',
                  },
                  {
                    src: `${basePath}maskable-icon-512x512.png`,
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
                navigateFallback: `${basePath}index.html`,
                navigateFallbackDenylist: [devSubpathDenylist],
              },
            }),
          ]
        : []),
    ],
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
