/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { localCopy } from './dev/localCopy.ts'

/**
 * Tells the browser what the published app may do: load its own files and talk to GitHub's
 * API, nothing else. This limits what a faulty or planted script could reach, such as the
 * access key. Only added to the published build: the dev server needs more freedom.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "connect-src 'self' https://api.github.com",
    "img-src 'self' blob: data:",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ')
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// The app is served from a sub-folder on GitHub Pages, so every asset path is relative.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    localCopy(),
    VitePWA({
      // A new version waits until the user agrees to reload (see src/app/UpdatePrompt.tsx).
      registerType: 'prompt',
      // Everything the app needs to open with no connection, fonts and icons included.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        // The id is read from the top of the site, so it names the app's own folder in full.
        id: '/Diet-Plan-App/',
        name: 'Dinner Plan',
        short_name: 'Dinner Plan',
        description: 'Plan dinners by protein, keep your recipes, and tick dishes off as you cook.',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#fffbeb',
        background_color: '#fffbeb',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
