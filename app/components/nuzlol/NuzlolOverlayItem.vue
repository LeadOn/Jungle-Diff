<script setup lang="ts">
import { computed } from 'vue'
import { getItemIconUrl } from '~/utils/ddragon'
import { nuzlolPlainText } from '~/utils/lol-nuzlol'
import type { LoLNuzlolLiveItemWarning } from '~/lib/types'

/**
 * The item overlay: an item held outside the build. A warning only, as the API words it since 2026-12-10: the
 * game is judged on the items it ends with, so there is time to sell it. Sized in `em` off the window
 * (`NuzlolOverlay`). Without a warning (placing the overlays), an empty slot. `compact` is the overlay at rest: the
 * warning sign and the items alone.
 */
const props = defineProps<{
  warning: LoLNuzlolLiveItemWarning | null
  version: string
  compact?: boolean
}>()

const items = computed(() => props.warning?.items ?? [])
const names = computed(() => (props.warning?.names ?? []).map(name => nuzlolPlainText(name)).join(', '))
const icon = (id: number) => (props.version ? getItemIconUrl(id, props.version) : '')
</script>

<template>
  <section
    v-if="compact"
    class="flex max-w-full items-center gap-[0.35em] rounded-2 border border-nz-red bg-nz-deep/85 px-[0.45em] py-[0.3em] text-[clamp(9px,min(3.6cqw,13cqh),24px)] text-nz-text"
    role="alert"
    :aria-label="`Hors build : ${names}`"
  >
    <Icon name="lucide:triangle-alert" class="size-[1.4em] shrink-0 text-nz-red-ink" aria-hidden="true" />
    <img v-for="id in items" :key="id" :src="icon(id)" alt="" class="size-[1.9em] shrink-0 rounded-1 border border-nz-red bg-nz-deep">
  </section>
  <section
    v-else
    class="flex max-h-full max-w-full items-center gap-[0.7em] overflow-hidden rounded-2 border border-nz-red bg-nz-deep/85 px-[0.8em] py-[0.5em] text-[clamp(9px,min(3.6cqw,13cqh),24px)] text-nz-text"
    role="alert"
  >
    <Icon name="lucide:triangle-alert" class="size-[1.6em] shrink-0 text-nz-red-ink" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col gap-[0.2em]">
      <p class="nz-cond m-0 text-[0.85em] tracking-[0.16em] text-nz-red-ink uppercase">Hors build</p>
      <p class="m-0 truncate text-[0.95em] font-semibold">{{ names || 'Un objet acheté hors build' }}</p>
      <p class="m-0 text-[0.7em] text-nz-text-2">Change-le avant la fin : le build est jugé sur tes objets de fin de game.</p>
    </div>
    <div class="flex shrink-0 gap-[0.25em]">
      <img v-for="id in items" :key="id" :src="icon(id)" alt="" class="size-[2.2em] rounded-1 border border-nz-red bg-nz-deep">
      <span v-if="!items.length" class="size-[2.2em] rounded-1 border border-dashed border-nz-line-2 bg-nz-deep" aria-hidden="true" />
    </div>
  </section>
</template>
