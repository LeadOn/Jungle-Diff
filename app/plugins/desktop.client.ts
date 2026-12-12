import { defineNuxtPlugin } from '#app'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useNuzlolLive } from '~/composables/useNuzlolLive'

/**
 * Inside the JungleDiff desktop app, connects the page to the native side that reads the League
 * client, then follows the game in progress for NuzLoL (the live band, the in-game overlays). Does
 * nothing in a plain browser, nor in an overlay's own window. Not awaited: the bridge must never delay
 * the first paint. Both composables are created here, synchronously, while the Nuxt context exists.
 */
export default defineNuxtPlugin({
  name: 'desktop',
  dependsOn: ['auth'],
  setup() {
    const live = useNuzlolLive()
    useDesktopClient().start()
      .then(() => live.start())
      .catch((error: unknown) => console.error('[desktop] bridge not started', error))
  },
})
