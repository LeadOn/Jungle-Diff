<script setup lang="ts">
import { computed } from 'vue'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { LoLCollectionDto } from '~/lib/types'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import { collectionSkinTiles } from '~/utils/lol-collection'
import LolSkinGrid from '~/components/lol/LolSkinGrid.vue'

/**
 * The profile's « Collection » tab: what the desktop app last read in this account's League client — its
 * skins, and how many champions it owns. Riot's API serves neither; an account the app never ran on has
 * none, and the tab then says how to get it.
 */
const props = defineProps<{
  collection: LoLCollectionDto | null
  champions: DdragonChampions | null
  loading: boolean
  failed: boolean
}>()

const emit = defineEmits<{ (e: 'retry'): void }>()

const tiles = computed(() => collectionSkinTiles(props.collection, props.champions))

const totalChampions = computed(() => (props.champions ? Object.keys(props.champions.champions).length : null))

const meta = computed(() => {
  const collection = props.collection
  if (!collection) return undefined
  const parts = [`${collection.skinCount} skin${collection.skinCount > 1 ? 's' : ''}`]
  if (collection.ownedChampionIds) {
    const owned = collection.ownedChampionIds.length
    parts.push(totalChampions.value ? `${owned}/${totalChampions.value} champions` : `${owned} champions`)
  }
  return parts.join(' · ')
})

const readAgo = computed(() => {
  const readOn = props.collection?.readOn
  if (!readOn) return null
  const date = new Date(readOn)
  return Number.isNaN(date.getTime()) ? null : `Lu par l'app il y a ${formatDistanceToNow(date, { locale: fr })}`
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="loading" aria-busy="true" class="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5">
      <UiSkeleton v-for="i in 12" :key="i" class="aspect-[308/560] w-full rounded-2" />
    </div>
    <UiErrorState
      v-else-if="failed"
      title="Collection indisponible"
      description="JungleDiff n'a pas répondu."
      retry-label="Réessayer"
      @retry="emit('retry')"
    />
    <UiEmptyState
      v-else-if="!collection"
      title="Collection inconnue"
      description="Riot ne publie ni les skins ni les champions d'un compte : seule l'application de bureau JungleDiff les lit, dans le client LoL. Elle les enverra la prochaine fois qu'elle tournera sur ce compte."
    />
    <UiPanel v-else title="Skins possédés" title-id="profile-collection" heading-tag="h2" :meta="meta">
      <div class="flex flex-col gap-3 px-4 pb-4">
        <p v-if="readAgo" class="type-small m-0 text-ink-2">{{ readAgo }}</p>
        <LolSkinGrid :tiles="tiles" empty-text="Aucun skin sur ce compte." />
      </div>
    </UiPanel>
  </div>
</template>
