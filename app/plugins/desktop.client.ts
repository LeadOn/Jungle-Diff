import { defineNuxtPlugin } from '#app'
import { useDesktopClient } from '~/composables/useDesktopClient'

/**
 * Inside the JungleDiff desktop app, connects the page to the native side that reads the League
 * client, then follows the game in progress for NuzLoL (the live band, the in-game overlays). Does
 * nothing in a plain browser, nor in an overlay's own window. Not awaited: the bridge must never delay
 * the first paint. The NuzLoL poll is only loaded inside the app (a browser never downloads it), and created
 * in the Nuxt context it was given.
 */
export default defineNuxtPlugin({
  name: 'desktop',
  dependsOn: ['auth'],
  setup(nuxtApp) {
    const desktop = useDesktopClient()
    if (!desktop.inApp) return
    desktop.start()
      .then(() => import('~/composables/useNuzlolLive'))
      .then(({ useNuzlolLive }) => nuxtApp.runWithContext(() => useNuzlolLive().start()))
      .catch((error: unknown) => console.error('[desktop] bridge not started', error))
  },
})
