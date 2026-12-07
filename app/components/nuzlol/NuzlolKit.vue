<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getItemIconUrl } from '~/utils/ddragon'
import { nuzlolKitSource, nuzlolPlainText, nuzlolRuneIcon } from '~/utils/lol-nuzlol'
import type { LoLNuzlolKit } from '~/lib/types'

/** An imposed build: its items, its keystone and where it comes from. */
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
const itemName = (id: number) => nuzlolPlainText(store.meta?.items.find(i => i.id === id)?.name ?? `Objet ${id}`)
const keystone = computed(() => {
  const id = props.kit?.keystone
  if (!id || !store.meta) return null
  for (const tree of store.meta.runes) {
    const rune = tree.keystones.find(k => k.id === id)
    if (rune) return rune
  }
  return null
})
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
        :src="nuzlolRuneIcon(keystone.icon)"
        :alt="keystone.name"
        :title="keystone.name"
        class="size-[30px] rounded-full border border-nz-gold/60 bg-nz-deep p-0.5"
      >
      <img
        v-for="id in items"
        :key="id"
        :src="version ? getItemIconUrl(id, version) : ''"
        :alt="itemName(id)"
        :title="itemName(id)"
        class="size-[30px] rounded-1 border border-nz-line-2 bg-nz-bg-2"
      >
      <span
        v-if="!items.length"
        class="nz-label text-[11px]"
        :class="night ? 'text-nz-text-2' : 'text-nz-muted'"
      >Build fixé à la 1re game qui respecte l’archétype</span>
    </div>
    <span
      v-if="!compact && source && items.length"
      class="text-[12px]"
      :class="night ? 'text-nz-text-2' : 'text-nz-muted'"
    >{{ source }}</span>
  </div>
</template>
