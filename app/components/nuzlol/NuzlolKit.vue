<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getItemIconUrl, getSummonerSpellIconUrl } from '~/utils/ddragon'
import { NUZLOL_SHARDS, NUZLOL_SPELLS, nuzlolKitSource, nuzlolPlainText, nuzlolRuneIcon, nuzlolSpellName } from '~/utils/lol-nuzlol'
import type { LoLNuzlolKit, LoLNuzlolMetaRuneDto } from '~/lib/types'

/**
 * An imposed build: its items, its summoner spells, its whole rune page (keystone, the runes of both trees,
 * the shards) and where it comes from. `compact` keeps the first line only.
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
// Every rune and tree by id, to name the rest of the page.
const runeIndex = computed(() => {
  const index = new Map<number, LoLNuzlolMetaRuneDto>()
  for (const tree of store.meta?.runes ?? []) {
    index.set(tree.id, { id: tree.id, name: tree.name, icon: tree.icon })
    for (const rune of [...tree.keystones, ...(tree.runes ?? [])]) index.set(rune.id, rune)
  }
  return index
})
const page = computed(() => props.kit?.page ?? null)
const primaryRunes = computed(() => (page.value?.perks ?? []).slice(1, 4).map(id => runeIndex.value.get(id) ?? { id, name: `Rune ${id}`, icon: '' }))
const secondaryRunes = computed(() => (page.value?.perks ?? []).slice(4, 6).map(id => runeIndex.value.get(id) ?? { id, name: `Rune ${id}`, icon: '' }))
const secondaryTree = computed(() => (page.value?.sub ? runeIndex.value.get(page.value.sub) ?? null : null))
const shards = computed(() => (page.value?.shards ?? []).map(id => NUZLOL_SHARDS[id] ?? `Stat ${id}`))
const spells = computed(() => (props.kit?.spells ?? []).filter(id => id > 0))
const spellIcon = (id: number) => (version.value && NUZLOL_SPELLS[id] ? getSummonerSpellIconUrl(NUZLOL_SPELLS[id].key, version.value) : '')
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
        v-for="id in spells"
        :key="`spell-${id}`"
        :src="spellIcon(id)"
        :alt="nuzlolSpellName(id)"
        :title="`Sort imposé : ${nuzlolSpellName(id)}`"
        class="size-[30px] rounded-1 border border-nz-gold/40 bg-nz-deep"
      >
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
    <div
      v-if="!compact && page && (primaryRunes.length || secondaryRunes.length || shards.length)"
      class="flex flex-wrap items-center gap-1"
      :aria-label="`Page de runes imposée : ${[keystone?.name, ...primaryRunes.map(r => r.name), ...secondaryRunes.map(r => r.name), ...shards].filter(Boolean).join(', ')}`"
    >
      <img
        v-for="rune in primaryRunes"
        :key="`p-${rune.id}`"
        :src="nuzlolRuneIcon(rune.icon)"
        :alt="rune.name"
        :title="rune.name"
        class="size-6 rounded-full border border-nz-line-2 bg-nz-deep p-0.5"
      >
      <span v-if="secondaryRunes.length" class="mx-0.5 h-4 w-px bg-nz-line-2" aria-hidden="true" />
      <img
        v-if="secondaryTree?.icon"
        :src="nuzlolRuneIcon(secondaryTree.icon)"
        :alt="secondaryTree.name"
        :title="`Arbre secondaire : ${secondaryTree.name}`"
        class="size-5 opacity-80"
      >
      <img
        v-for="rune in secondaryRunes"
        :key="`s-${rune.id}`"
        :src="nuzlolRuneIcon(rune.icon)"
        :alt="rune.name"
        :title="rune.name"
        class="size-6 rounded-full border border-nz-line-2 bg-nz-deep p-0.5"
      >
      <span v-if="shards.length" class="ml-1 text-[11.5px]" :class="night ? 'text-nz-text-2' : 'text-nz-muted'">{{ shards.join(' · ') }}</span>
    </div>
    <span
      v-if="!compact && source && items.length"
      class="text-[12px]"
      :class="night ? 'text-nz-text-2' : 'text-nz-muted'"
    >{{ source }}</span>
  </div>
</template>
