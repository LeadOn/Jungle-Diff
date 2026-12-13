<script setup lang="ts">
import { computed } from 'vue'
import LolSkinGrid from '~/components/lol/LolSkinGrid.vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopClientData } from '~/lib/types/desktop'
import { normaliseSearch } from '~/utils/lol-collection'
import type { SkinTile } from '~/utils/lol-collection'

/** « Collection »: the skins and champions the client says are owned, read on demand. */
const props = defineProps<{
  client: DesktopClientData
  table: DdragonChampions | null
}>()

const tiles = computed<SkinTile[]>(() =>
  props.client.skins.flatMap(champion =>
    champion.skins.map(skin => ({
      id: skin.id,
      name: skin.name,
      champion: champion.championName,
      ddragonId: champion.championAlias || null,
      num: skin.num,
      haystack: normaliseSearch(`${skin.name} ${champion.championName}`),
    }))),
)

const championTotal = computed(() => (props.table ? Object.keys(props.table.champions).length : null))
const meta = computed(() => {
  const champions = championTotal.value ? `${props.client.championsOwned}/${championTotal.value} champions` : `${props.client.championsOwned} champions`
  return `${tiles.value.length} skins · ${champions}`
})
</script>

<template>
  <UiPanel heading-tag="h3" title="Skins possédés" :meta="meta">
    <div class="px-4 pb-4">
      <LolSkinGrid :tiles="tiles" empty-text="Aucun skin lu : le client charge peut-être encore sa collection." />
    </div>
  </UiPanel>
</template>
