import { defineNuxtPlugin } from '#app'
import { useDesktopClient } from '~/composables/useDesktopClient'

/**
 * Inside the JungleDiff desktop app, connects the page to the native side that reads the League
 * client. Does nothing in a plain browser. Not awaited: the bridge must never delay the first paint.
 */
export default defineNuxtPlugin({
  name: 'desktop',
  dependsOn: ['auth'],
  setup() {
    void useDesktopClient().start()
  },
})
