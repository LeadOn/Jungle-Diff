<script setup lang="ts">
import { computed } from 'vue'
import type { LoLNuzlolChampionStatus } from '~/lib/types'
import { nuzlolLoadingArt, nuzlolOnArtError } from '~/utils/lol-nuzlol'

/**
 * A champion's loading-screen portrait, the card every NuzLoL list is made of. A fallen champion is
 * drawn in grey, one given in a trade dimmed under a teal « Échangé »; a shiny wears the holographic sheen and frame of the standalone app, never gold.
 */
const props = withDefaults(defineProps<{
  championId: string
  skinNum?: number
  name: string
  sub?: string
  shiny?: boolean
  level?: number | null
  status?: LoLNuzlolChampionStatus
  size?: 'sm' | 'md' | 'lg'
  selected?: boolean
  /** Fills its grid cell instead of the size's fixed width; the size still picks the captions. */
  fluid?: boolean
  /** Games it still sits out at its affinity limit: drawn locked while above 0. */
  rest?: number
}>(), {
  skinNum: 0,
  sub: undefined,
  shiny: false,
  level: null,
  status: 'alive',
  size: 'md',
  selected: false,
  fluid: false,
  rest: 0,
})

const art = computed(() => nuzlolLoadingArt(props.championId, props.skinNum))

// Data Dragon lacks the loading art of some recent skins: fall back to the base skin, then to the initials.
const onArtError = (event: Event) => nuzlolOnArtError(event, props.championId)
// Away from the team: fallen, gone or given in a trade. Only the first two are drawn as a loss.
const away = computed(() => props.status !== 'alive')
const traded = computed(() => props.status === 'traded')
const resting = computed(() => !away.value && props.rest > 0)
const initials = computed(() => props.name.slice(0, 2).toUpperCase())

const WIDTHS = { sm: 'w-[84px]', md: 'w-[120px]', lg: 'w-[176px]' } as const
</script>

<template>
  <!-- A hovered button around the card lights its frame, as in the standalone app. -->
  <figure
    class="relative m-0 shrink-0 overflow-hidden rounded-2 border bg-nz-deep transition-[border-color,box-shadow,transform] duration-150 ease-out"
    :class="[
      fluid ? 'w-full' : WIDTHS[size],
      selected ? 'border-nz-red nz-glow-red'
      : shiny && !away ? 'nz-shiny-frame'
        : 'border-nz-line-2 [button:hover>&]:-translate-y-0.5 [button:hover>&]:border-nz-gold [button:hover>&]:nz-lift',
    ]"
  >
    <div class="relative aspect-[308/560]" data-photo>
      <span class="nz-cond absolute inset-0 flex items-center justify-center text-[1.5rem] text-nz-muted">{{ initials }}</span>
      <img
        v-if="art"
        :key="art"
        :src="art"
        alt=""
        loading="lazy"
        class="absolute inset-0 size-full object-cover object-[50%_12%] transition-[filter] duration-200 ease-out"
        :class="traded ? 'opacity-70 brightness-75' : away ? 'opacity-60 grayscale brightness-75' : resting ? 'grayscale brightness-50' : ''"
        @error="onArtError"
      >
      <span v-if="shiny && !away" class="nz-holo absolute inset-0" aria-hidden="true" />
      <div class="nz-art-fade absolute inset-0" />
      <span v-if="level != null" title="Niveau" class="nz-tag absolute top-1.5 left-1.5 text-nz-text">
        <template v-if="size !== 'sm'">Niv.</template> {{ level }}
      </span>
      <span v-if="shiny" title="Shiny" class="nz-shiny-tag absolute top-1.5 right-1.5">
        <Icon name="lucide:sparkles" class="size-3" aria-hidden="true" />
        <template v-if="size !== 'sm'">Shiny</template>
      </span>
      <span
        v-if="traded"
        class="nz-label absolute inset-x-1.5 top-[42%] inline-flex items-center justify-center gap-1 rounded-[3px] border border-nz-teal/60 bg-nz-deep/90 py-1 text-center text-nz-teal"
      ><Icon name="lucide:arrow-left-right" class="size-3" aria-hidden="true" />Échangé</span>
      <span
        v-else-if="away"
        class="nz-label absolute inset-x-1.5 top-[42%] rounded-[3px] py-1 text-center text-nz-white"
        :class="status === 'dead' ? 'bg-nz-red/90' : 'bg-nz-deep/85 text-nz-text-2'"
      >{{ status === 'dead' ? 'Tombé' : 'Parti' }}</span>
      <span
        v-else-if="resting"
        class="nz-label absolute inset-x-1.5 top-[38%] flex flex-col items-center gap-0.5 rounded-[3px] border border-nz-amber/60 bg-nz-deep/90 py-1.5 text-center text-nz-amber"
        :title="`Au repos : il ne peut pas être joué pendant ${rest} game${rest > 1 ? 's' : ''} (une game avec lui ne compte pas)`"
      >
        <span class="inline-flex items-center gap-1"><Icon name="lucide:lock" class="size-3" aria-hidden="true" />Au repos</span>
        <small v-if="size !== 'sm'" class="text-[10px] text-nz-text-2">encore {{ rest }} game{{ rest > 1 ? 's' : '' }}</small>
      </span>
    </div>
    <figcaption class="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 px-2 pb-2">
      <span class="nz-cond block truncate text-nz-text" :class="size === 'lg' ? 'text-[22px]' : size === 'md' ? 'text-[17px]' : 'text-[14px]'">{{ name }}</span>
      <span v-if="sub && size !== 'sm'" class="nz-label block truncate text-[10px] text-nz-gold-2">{{ sub }}</span>
    </figcaption>
  </figure>
</template>
