<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { nuzlolLoadingArt } from '~/utils/lol-nuzlol'

export interface NuzlolStripTile {
  key: string
  /** Data Dragon champion ID, for the art. */
  id: string
  name: string
  /** The skin drawn on the tile, 0 or absent for the base skin. */
  skinNum?: number
  skinName?: string
}

/**
 * The case-opening strip: loading-screen tiles (champions, and skins the player owns) glide past a
 * needle and stop on the winner. The winner is always the API's draw; the tiles around it are
 * decoration. A change of `spinKey` rolls the strip for `duration` ms; under reduced motion it lands
 * at once. With a winner and no roll pending, it simply rests on it.
 */
const props = withDefaults(defineProps<{
  candidates: readonly NuzlolStripTile[]
  winner: NuzlolStripTile | null
  spinKey?: string | number | null
  /** Length of the glide, in milliseconds. */
  duration?: number
}>(), {
  spinKey: null,
  duration: 11000,
})

const emit = defineEmits<{
  landed: []
}>()

const TILE = 116
const LANDING = 52
const strip = ref<HTMLElement | null>(null)
const sequence = ref<NuzlolStripTile[]>([])
const offset = ref(0)
const rolling = ref(false)
let fallback: ReturnType<typeof setTimeout> | null = null

const artOf = (tile: NuzlolStripTile) => nuzlolLoadingArt(tile.id, tile.skinNum ?? 0)

// Data Dragon lacks the loading art of some recent skins: fall back to the base skin, then to nothing.
const onArtError = (event: Event, tile: NuzlolStripTile) => {
  const img = event.target as HTMLImageElement
  const base = nuzlolLoadingArt(tile.id, 0)
  if (img.src !== base) img.src = base
  else img.classList.add('invisible')
}

const buildSequence = (land: NuzlolStripTile | null) => {
  const pool = props.candidates.length ? props.candidates : land ? [land] : []
  const tiles: NuzlolStripTile[] = []
  for (let i = 0; i < LANDING + 5 && pool.length; i++) {
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (pick) tiles.push(pick)
  }
  if (land) tiles[LANDING] = land
  sequence.value = tiles
}

const centeredOn = (slot: number, jitter = 0) => {
  const width = strip.value?.clientWidth ?? 600
  return -(slot * TILE - width / 2 + TILE / 2 + jitter)
}

const finish = () => {
  if (fallback) clearTimeout(fallback)
  fallback = null
  if (!rolling.value) return
  rolling.value = false
  emit('landed')
}

const roll = async () => {
  buildSequence(props.winner)
  rolling.value = false
  offset.value = 0
  await nextTick()
  rolling.value = true
  // One painted frame at the start, then the long glide: the transition needs a start it has drawn.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    offset.value = centeredOn(LANDING, (Math.random() - 0.5) * (TILE * 0.6))
  }))
  fallback = setTimeout(finish, props.duration + 1500)
}

watch(() => props.spinKey, (key, before) => {
  if (key != null && key !== before && props.winner) void roll()
})

buildSequence(props.winner)

onMounted(() => {
  // A strip shown after its draw rests on the winner, without a glide.
  if (props.winner && props.spinKey == null) offset.value = centeredOn(LANDING)
})

onBeforeUnmount(() => {
  if (fallback) clearTimeout(fallback)
})
</script>

<template>
  <div
    ref="strip"
    class="relative h-[236px] overflow-hidden rounded-2 border border-nz-line-2 bg-nz-bg-2 bg-[radial-gradient(600px_200px_at_50%_50%,color-mix(in_oklch,var(--nz-gold)_10%,transparent),transparent)] [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]"
  >
    <div
      class="absolute top-3.5 left-0 flex"
      :class="rolling ? 'nz-roll' : ''"
      :style="{ transform: `translateX(${offset}px)`, '--nz-roll': `${duration}ms` }"
      @transitionend="finish"
    >
      <div v-for="(tile, i) in sequence" :key="i" class="w-[116px] shrink-0 px-1.5">
        <div class="relative h-[206px] overflow-hidden rounded-2 border border-nz-line-2 bg-nz-deep" data-photo>
          <img v-if="artOf(tile)" :src="artOf(tile)" alt="" decoding="async" class="absolute inset-0 size-full object-cover object-[50%_12%]" @error="onArtError($event, tile)">
          <div class="nz-art-fade absolute inset-0" />
          <span class="absolute inset-x-2 bottom-2 flex flex-col gap-0.5">
            <span class="nz-cond truncate text-[15px] text-nz-text">{{ tile.name }}</span>
            <span v-if="tile.skinNum && tile.skinName" class="nz-label truncate text-[9.5px] text-nz-gold-2">{{ tile.skinName }}</span>
          </span>
        </div>
      </div>
    </div>
    <!-- The needle: a red line with a notch at each end. -->
    <span aria-hidden="true" class="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-nz-red shadow-[0_0_18px_var(--nz-red)]" />
    <span aria-hidden="true" class="absolute top-0 left-1/2 size-0 -translate-x-1/2 border-x-[9px] border-t-[10px] border-x-transparent border-t-nz-red" />
    <span aria-hidden="true" class="absolute bottom-0 left-1/2 size-0 -translate-x-1/2 border-x-[9px] border-b-[10px] border-x-transparent border-b-nz-red" />
  </div>
</template>

<style scoped>
/* The case-opening glide: long, decelerating, once per spin. Reduced motion lands it at once. */
.nz-roll {
  transition: transform var(--nz-roll, 11s) cubic-bezier(0.1, 0.75, 0.12, 1);
}

@media (prefers-reduced-motion: reduce) {
  .nz-roll {
    transition-duration: 1ms;
  }
}
</style>
