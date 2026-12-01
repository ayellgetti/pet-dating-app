import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// The browser talks to one origin, so the session cookie and the API's Origin check work unchanged.
// Set in Docker, where the API runs in its own container.
const proxy = { '/api': process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:4000' };

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'PET Dating App',
        short_name: 'PET',
        description: 'Meet other pet owners for playdates and companionship.',
        theme_color: '#d81b60',
        background_color: '#faf9fb',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // App shell only (doc 20, ADR-007): nothing from /api is ever cached.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [],
      },
    }),
  ],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
  test: { environment: 'jsdom' },
});
