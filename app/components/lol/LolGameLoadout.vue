<script setup lang="ts">
import { computed } from 'vue'
import type { ParticipantLoadout } from '~/utils/lol-loadout'

/**
 * A participant's summoner spells and runes as a two-by-two block, the way the client's scoreboard draws
 * them: spells on the left, keystone over the secondary tree on the right. Rune art is transparent, so
 * its cells sit on night tiles in both themes. An unrecorded spell stays an empty tile; a game without
 * runes (a custom game, or one stored before the API kept them) draws the spells alone.
 */
const props = withDefaults(defineProps<{
  loadout: ParticipantLoadout
  /** Edge of one cell, in px. */
  size?: number
}>(), { size: 22 })

const sizeVar = computed(() => ({ '--cell': `${props.size}px` }))

const summary = computed(() => {
  const spells = props.loadout.spells.filter(spell => spell !== null).map(spell => spell.name)
  return [
    spells.length > 0 ? `Sorts : ${spells.join(', ')}` : '',
    props.loadout.keystone ? `Rune clé : ${props.loadout.keystone.name}` : '',
    props.loadout.secondary ? `Arbre secondaire : ${props.loadout.secondary.name}` : '',
  ].filter(Boolean).join(' · ')
})
</script>

<template>
  <span
    class="grid shrink-0 grid-flow-col grid-rows-2 gap-0.5"
    :style="sizeVar"
    :title="summary"
    role="img"
    :aria-label="summary"
  >
    <template v-for="(spell, index) in loadout.spells" :key="`spell-${index}`">
      <img
        v-if="spell"
        :src="spell.url"
        alt=""
        class="block size-(--cell) rounded-1 bg-sunken object-cover"
      >
      <i v-else class="block size-(--cell) rounded-1 bg-sunken" />
    </template>
    <template v-if="loadout.keystone">
      <span class="flex size-(--cell) items-center justify-center rounded-1 bg-night">
        <img :src="loadout.keystone.url" alt="" class="size-full object-contain">
      </span>
      <span class="flex size-(--cell) items-center justify-center rounded-1 bg-night">
        <img v-if="loadout.secondary" :src="loadout.secondary.url" alt="" class="size-[62%] object-contain">
      </span>
    </template>
  </span>
</template>
