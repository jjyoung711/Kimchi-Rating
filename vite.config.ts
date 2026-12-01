import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version waits until the app says it is a good moment (see src/lib/updates.ts).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Kimchi Rating — My K-Content Diary',
        short_name: 'Kimchi Rating',
        description: 'Your personal diary and Top Ranking of K-dramas, K-movies, K-TV shows and K-YouTube channels.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#fdf8ef',
        theme_color: '#fdf8ef',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The title list is pre-cached so search works offline.
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        // Never cache Supabase API calls in the service worker; the diary has its own offline copy.
        navigateFallbackDenylist: [/^\/auth\/v1\//, /^\/rest\/v1\//, /^\/\.well-known\//],
        cleanupOutdatedCaches: true,
        // Once the app asks a waiting version to take over, it takes over this page too (then the page reloads once).
        clientsClaim: true,
      },
    }),
  ],
  // The title list is one lazy chunk (about 100 kB gzipped).
  build: { target: 'es2020', sourcemap: false, chunkSizeWarningLimit: 1600 },
});
