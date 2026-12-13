import type { Ref } from 'vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'

// Module-level, like `useDdragonLoadout`: every caller shares one key, one fetch and one ref.
const fetchChampions = () => $fetch<DdragonChampions>('/api/ddragon/champions')
const noChampions = () => null

/**
 * Every champion's id, French name and skin names by numeric key (`/api/ddragon/champions`). Read on the
 * client only (`server: false`): the table weighs about a hundred kilobytes and only blocks read after
 * mount use it. `null` until loaded or when Data Dragon fails.
 */
export function useDdragonChampions(): Ref<DdragonChampions | null> {
  const { data } = useAsyncData('ddragon-champions', fetchChampions, { lazy: true, server: false, default: noChampions })
  return data
}
