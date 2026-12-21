import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(new Date().toISOString().slice(0, 16) + 'Z'),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Registration lives in src/app/serviceWorker.ts so that only the tab that
      // asked for a refresh reloads; other tabs may have a half-filled form.
      injectRegister: false,
      registerType: 'prompt',
      manifest: {
        name: 'ReliefMesh',
        short_name: 'ReliefMesh',
        description: 'Offline field register for a simulated flood exercise in Feni, Bangladesh.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F7F8F5',
        theme_color: '#F7F8F5',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything the app can ever load, including lazy chunks for unvisited routes.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
})
