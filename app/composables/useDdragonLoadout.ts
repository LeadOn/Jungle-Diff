import type { Ref } from 'vue'
import type { DdragonLoadout } from '#shared/types/ddragon-loadout'

// Module-level so that every caller registers the same key with the same handler and options: Nuxt
// then shares one fetch and one ref between a feed's cards or a scoreboard's rows.
const fetchLoadout = () => $fetch<DdragonLoadout>('/api/ddragon/loadout')
const noLoadout = () => null

/**
 * The names and icons of runes and summoner spells (`/api/ddragon/loadout`), read once for the page.
 * Awaited during SSR, so the server HTML already holds the icons; `null` until loaded or when Data
 * Dragon fails, and the cards then simply draw no loadout.
 */
export function useDdragonLoadout(): Ref<DdragonLoadout | null> {
  const { data } = useAsyncData('ddragon-loadout', fetchLoadout, { lazy: true, default: noLoadout })
  return data
}
