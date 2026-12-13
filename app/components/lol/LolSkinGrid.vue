<script setup lang="ts">
import { computed, ref } from 'vue'
import { nuzlolLoadingArt } from '~/utils/lol-nuzlol'
import { filterSkinTiles } from '~/utils/lol-collection'
import type { SkinTile } from '~/utils/lol-collection'

/**
 * A grid of owned skins in their loading-screen art, searchable, the first ones shown and the rest on
 * demand. Shared by the profile's « Collection » tab and the desktop page. A skin Data Dragon has no art
 * for yet (released since its patch) shows its champion's name instead of a broken image.
 */
const props = withDefaults(defineProps<{
  tiles: SkinTile[]
  /** What to say when there is no skin at all. */
  emptyText?: string
  preview?: number
}>(), {
  emptyText: 'Aucun skin.',
  preview: 48,
})

const query = ref('')
const showAll = ref(false)
const broken = ref(new Set<number>())
const markBroken = (id: number) => {
  broken.value = new Set(broken.value).add(id)
}

const matching = computed(() => filterSkinTiles(props.tiles, query.value))
const visible = computed(() => (showAll.value || query.value.trim() ? matching.value : matching.value.slice(0, props.preview)))
</script>

<template>
  <div class="flex flex-col gap-3">
    <input
      v-if="tiles.length"
      v-model="query"
      type="search"
      aria-label="Chercher un skin ou un champion"
      placeholder="Chercher un skin ou un champion…"
      class="h-9 w-full max-w-[360px] rounded-2 border border-line bg-sunken px-3 text-[0.8125rem] text-ink placeholder:text-ink-3 focus:border-line-strong"
    >
    <ul v-if="visible.length" class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5 p-0">
      <li v-for="tile in visible" :key="tile.id" class="flex min-w-0 flex-col gap-1">
        <img
          v-if="tile.ddragonId && !broken.has(tile.id)"
          :src="nuzlolLoadingArt(tile.ddragonId, tile.num)"
          :alt="tile.name"
          loading="lazy"
          class="aspect-[308/560] w-full rounded-2 bg-sunken object-cover"
          @error="markBroken(tile.id)"
        >
        <span v-else class="flex aspect-[308/560] w-full items-center justify-center rounded-2 bg-sunken px-2 text-center text-[11px] text-ink-3">
          {{ tile.champion }}
        </span>
        <span class="line-clamp-2 text-[11.5px] leading-tight font-semibold text-ink" :title="tile.name">{{ tile.name }}</span>
      </li>
    </ul>
    <p v-else class="type-small m-0 text-ink-3">{{ tiles.length ? 'Aucun skin ne correspond.' : emptyText }}</p>
    <UiButton
      v-if="!showAll && !query.trim() && matching.length > preview"
      variant="quiet"
      size="sm"
      class="self-start"
      @click="showAll = true"
    >
      Afficher les {{ matching.length }} skins
    </UiButton>
  </div>
</template>
