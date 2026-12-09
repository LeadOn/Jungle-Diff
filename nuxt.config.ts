import { defineNuxtConfig } from 'nuxt/config'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-08-09',
  future: {
    compatibilityVersion: 4
  },
  ssr: true,

  modules: [
    '@pinia/nuxt',
    '@nuxt/eslint',
    '@nuxt/icon',
    '@nuxt/fonts'
  ],

  icon: {
    clientBundle: {
      scan: true
    },
    serverBundle: {
      collections: ['lucide']
    }
  },

  fonts: {
    // Fonts are downloaded at build time and served from our own origin: no render-blocking
    // request to fonts.googleapis.com at runtime (performance + GDPR), and a third-party-free CSP.
    families: [
      {
        name: 'Archivo',
        provider: 'google',
        weights: ['100 900'],
        styles: ['normal'],
        variableAxis: { wdth: [{ min: 62, max: 125 }] },
      },
      { name: 'Geist Mono', provider: 'google', weights: [400, 500, 600, 700] },
      // NuzLoL's own faces, the standalone app's: only its pages (`.nz-skin`) use them.
      { name: 'Barlow Condensed', provider: 'google', weights: [500, 600, 700, 800], styles: ['normal'] },
      { name: 'Inter', provider: 'google', weights: ['400 700'], styles: ['normal'] }
    ]
  },

  vite: {
    plugins: [
      tailwindcss()
    ]
  },

  css: ['~/assets/css/main.css'],

  routeRules: {
    // Listing pages are identical for every visitor: serve them from the Nitro cache and
    // revalidate in the background instead of replaying the API calls on each visit.
    '/': { swr: 60 },
    '/stats': { swr: 60 },
    // Authenticated pages must never be cached.
    '/settings': { swr: false, headers: { 'cache-control': 'no-store' } },
    // The admin space is rendered per user (and refused to non-admins): never cache it.
    '/admin': { swr: false, headers: { 'cache-control': 'no-store' } },
    '/admin/**': { swr: false, headers: { 'cache-control': 'no-store' } },
    '/api/auth/**': { headers: { 'cache-control': 'no-store' } }
  },

  nitro: {
    compressPublicAssets: { gzip: true, brotli: true }
  },

  runtimeConfig: {
    // --- Private (server only) ---
    // Target of the `/api/gameon` proxy. Falls back to the public URL when unset.
    gameOnApiUrl: '',
    keycloak: {
      // Optional: only set this when the Keycloak client is confidential.
      // Empty = public client, the code exchange relies on PKCE alone.
      clientSecret: ''
    },
    // GitHub repository whose `desktop-v*` releases feed the desktop app's updater (`/api/desktop/update`).
    desktopReleasesRepo: 'LeadOn/Jungle-Diff',
    // --- Public (exposed to the browser) ---
    public: {
      appVersion: pkg.version,
      // Only used to build image URLs (<img src>), which are anonymous.
      // Data calls go through the `/api/gameon` proxy.
      gameOnApiUrl: '',
      // Target of the header's PeekDiff button, the crew's Valorant twin.
      peekDiffUrl: 'https://val.junglediff.fr',
      // Where the desktop app is downloaded: the repository's latest GitHub release.
      desktopDownloadUrl: 'https://github.com/LeadOn/Jungle-Diff/releases/latest',
      keycloak: {
        authority: '',
        clientId: '',
        realm: ''
      }
    }
  },

  typescript: {
    strict: true,
    typeCheck: true
  }
})
