<script setup lang="ts">
import { computed } from 'vue'
import { getChampionIconUrl } from '~/utils/ddragon'
import type { LoLNuzlolChampionRef } from '~/lib/types'

/**
 * The kill drop overlay: the champions a kill already dropped this game (the very draw the API makes at the
 * end), each arriving with a flourish. Sized in `em` off the window (`NuzlolOverlay`). Without a drop
 * (placing the overlays), an empty slot. `compact` is the overlay at rest: the champions' faces alone.
 */
const props = defineProps<{
  drops: LoLNuzlolChampionRef[]
  /** Drops join even on a loss. */
  onDefeat: boolean
  version: string
  compact?: boolean
}>()

const joins = computed(() => {
  const subject = props.drops.length > 1 ? 'Ils rejoignent' : 'Il rejoint'
  return props.onDefeat ? `${subject} la run, même en défaite.` : `${subject} la run si tu gagnes.`
})
const icon = (drop: LoLNuzlolChampionRef) => (drop.id && props.version ? getChampionIconUrl(drop.id, props.version) : '')
</script>

<template>
  <section
    v-if="compact"
    class="flex max-w-full flex-wrap items-center gap-[0.3em] rounded-2 border border-nz-gold/70 bg-nz-deep/85 px-[0.45em] py-[0.3em] text-[clamp(9px,min(4.6cqw,13cqh),26px)] text-nz-text"
    role="status"
    :aria-label="`Drop sur kill : ${drops.map(drop => drop.name).join(', ')}`"
  >
    <span class="nz-cond text-[0.75em] tracking-[0.16em] text-nz-gold uppercase">Drop</span>
    <template v-for="drop in drops" :key="drop.key">
      <img v-if="icon(drop)" :src="icon(drop)" alt="" class="size-[1.9em] shrink-0 rounded-1 border border-nz-gold bg-nz-deep nz-glow-gold">
      <span v-else class="nz-cond text-[0.85em] uppercase">{{ drop.name }}</span>
    </template>
  </section>
  <section
    v-else
    class="flex max-h-full max-w-full flex-col gap-[0.4em] overflow-hidden rounded-2 border border-nz-gold/70 bg-nz-deep/85 px-[0.8em] py-[0.5em] text-[clamp(9px,min(4.6cqw,13cqh),26px)] text-nz-text"
    role="status"
    aria-live="polite"
  >
    <p class="m-0 flex min-w-0 flex-wrap items-baseline gap-x-[0.5em]">
      <span class="nz-cond text-[0.85em] tracking-[0.16em] text-nz-gold uppercase">Drop sur kill</span>
      <span class="text-[0.66em] text-nz-text-2">{{ drops.length ? joins : 'Le champion tué qui droppe s’affiche ici.' }}</span>
    </p>
    <TransitionGroup
      tag="ul"
      class="m-0 flex list-none flex-wrap gap-x-[0.7em] gap-y-[0.3em] p-0"
      enter-active-class="transition duration-500 ease-out"
      enter-from-class="scale-125 opacity-0"
    >
      <li v-for="drop in drops" :key="drop.key" class="flex min-w-0 items-center gap-[0.4em]">
        <img v-if="icon(drop)" :src="icon(drop)" alt="" class="size-[2.2em] shrink-0 rounded-1 border border-nz-gold bg-nz-deep nz-glow-gold">
        <span class="nz-cond truncate text-[0.95em] uppercase">{{ drop.name }}</span>
      </li>
      <li v-if="!drops.length" key="slot" class="flex items-center gap-[0.4em]" aria-hidden="true">
        <span class="size-[2.2em] rounded-1 border border-dashed border-nz-line-2 bg-nz-deep" />
      </li>
    </TransitionGroup>
  </section>
</template>
