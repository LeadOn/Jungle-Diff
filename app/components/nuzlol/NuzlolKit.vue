<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getItemIconUrl } from '~/utils/ddragon'
import { nuzlolItemName, nuzlolKitSource } from '~/utils/lol-nuzlol'
import { nuzlolKitRunes } from '~/utils/lol-nuzlol-runes'
import type { LoLNuzlolKit } from '~/lib/types'
import LolRunePage from '~/components/lol/LolRunePage.vue'

/**
 * An imposed build: its keystone and items, its whole rune page as the client draws it (`LolRunePage`) and where it
 * comes from. `compact` keeps the first line only.
 */
const props = withDefaults(defineProps<{
  kit: LoLNuzlolKit | null
  archetype?: string | null
  tone?: 'surface' | 'night'
  compact?: boolean
}>(), {
  archetype: null,
  tone: 'surface',
  compact: false,
})

const store = useNuzlolStore()

const version = computed(() => store.meta?.version ?? '')
const items = computed(() => (props.kit?.items ?? []).filter(id => id > 0))
const itemName = (id: number) => nuzlolItemName(store.meta, id)
const runes = computed(() => nuzlolKitRunes(store.meta, props.kit))
const keystone = computed(() => runes.value.keystone)
const source = computed(() => nuzlolKitSource(props.kit))
const night = computed(() => props.tone === 'night')
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <div class="flex flex-wrap items-center gap-1">
      <span
        v-if="archetype"
        class="nz-tag mr-0.5 h-[30px] px-2 text-[12px]"
        :class="night ? 'text-nz-text' : 'border-nz-line-2 bg-nz-bg-2 text-nz-text'"
      >{{ archetype }}</span>
      <img
        v-if="keystone"
        :src="keystone.icon"
        :alt="keystone.name"
        :title="keystone.name"
        class="size-[30px] rounded-full border border-nz-gold/60 bg-nz-deep p-0.5"
      >
      <template v-if="version">
        <img
          v-for="id in items"
          :key="id"
          :src="getItemIconUrl(id, version)"
          :alt="itemName(id)"
          :title="itemName(id)"
          class="size-[30px] rounded-1 border border-nz-line-2 bg-nz-bg-2"
        >
      </template>
      <span
        v-if="!items.length"
        class="nz-label text-[11px]"
        :class="night ? 'text-nz-text-2' : 'text-nz-muted'"
      >Build fixé à la 1re game qui respecte l’archétype</span>
    </div>
    <LolRunePage v-if="!compact && runes.page" :view="runes.page" size="sm" label="Page de runes imposée" />
    <span
      v-if="!compact && source && items.length"
      class="text-[12px]"
      :class="night ? 'text-nz-text-2' : 'text-nz-muted'"
    >{{ source }}</span>
  </div>
</template>
