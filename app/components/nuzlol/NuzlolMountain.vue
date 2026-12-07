<script setup lang="ts">
import { computed } from 'vue'
import { useEntered } from '~/composables/useEntered'
import { tierTint } from '~/utils/lol-tier'
import { NUZLOL_TIERS, nuzlolAbsLp } from '~/utils/lol-nuzlol'
import type { LoLNuzlolRank } from '~/lib/types'

/**
 * The climb, drawn as a mountain: one flag per tier from Iron at the foot to Challenger at the summit,
 * the point where the run stands, its peak and where it started. Ten equal bands, so the summit stays
 * in sight however low the run is; the apex tiers split Master's LP (0–199 Master, 200–499
 * Grandmaster, 500+ Challenger) since Riot's real cut-offs move every day.
 */
const props = withDefaults(defineProps<{
  rank: LoLNuzlolRank | null
  peakAbs?: number | null
  startAbs?: number | null
  normal?: boolean
}>(), {
  peakAbs: null,
  startAbs: null,
  normal: false,
})

const BAND = 64
const WIDTH = 260
const HEIGHT = BAND * NUZLOL_TIERS.length + 24
const TIER_LABELS: Record<string, string> = {
  IRON: 'Iron', BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold', PLATINUM: 'Platinum',
  EMERALD: 'Emerald', DIAMOND: 'Diamond', MASTER: 'Master', GRANDMASTER: 'Grandmaster', CHALLENGER: 'Challenger',
}

const entered = useEntered()

/** Absolute LP to a height in bands, 0 at the foot. */
const bandsOf = (abs: number): number => {
  if (abs < 2800) return Math.max(0, abs / 400)
  const lp = abs - 2800
  if (lp < 200) return 7 + lp / 200
  if (lp < 500) return 8 + (lp - 200) / 300
  return 9 + Math.min(1, (lp - 500) / 700)
}

const yOf = (bands: number) => HEIGHT - 12 - bands * BAND

/** The trail zigzags up the slope, one turn per tier. */
const xOf = (bands: number) => {
  const t = bands % 2
  const turn = t < 1 ? t : 2 - t
  const narrowing = 1 - bands / (NUZLOL_TIERS.length + 2)
  return WIDTH / 2 + (turn - 0.5) * 120 * narrowing
}

const trail = computed(() => {
  const points: string[] = []
  for (let b = 0; b <= NUZLOL_TIERS.length; b += 0.25) points.push(`${xOf(b).toFixed(1)},${yOf(b).toFixed(1)}`)
  return points.join(' ')
})

const ridge = `M 0 ${HEIGHT} L ${WIDTH * 0.1} ${HEIGHT * 0.72} L ${WIDTH * 0.24} ${HEIGHT * 0.5} L ${WIDTH * 0.34} ${HEIGHT * 0.3} L ${WIDTH * 0.44} ${HEIGHT * 0.12} L ${WIDTH / 2} 6 L ${WIDTH * 0.57} ${HEIGHT * 0.1} L ${WIDTH * 0.68} ${HEIGHT * 0.28} L ${WIDTH * 0.8} ${HEIGHT * 0.52} L ${WIDTH * 0.92} ${HEIGHT * 0.74} L ${WIDTH} ${HEIGHT} Z`

const flags = computed(() => NUZLOL_TIERS.map((tier, i) => ({
  tier,
  label: TIER_LABELS[tier] ?? tier,
  x: xOf(i),
  y: yOf(i),
  tint: tierTint(tier),
})))

const marker = (abs: number | null | undefined) => {
  if (abs == null) return null
  const b = bandsOf(abs)
  return { x: xOf(b), y: yOf(b) }
}

const here = computed(() => marker(nuzlolAbsLp(props.rank)))
const peak = computed(() => marker(props.peakAbs))
const start = computed(() => marker(props.startAbs))
const reachedTier = computed(() => {
  const abs = nuzlolAbsLp(props.rank)
  return abs == null ? -1 : Math.floor(bandsOf(abs))
})

/** Grows from the foot once mounted, so hydration matches what the server painted. */
const hereShown = computed(() => (entered.value ? here.value : start.value ?? { x: xOf(0), y: yOf(0) }))
</script>

<template>
  <figure class="m-0">
    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      role="img"
      :aria-label="here ? 'Montagne des rangs : position de la run' : 'Montagne des rangs : rang inconnu'"
      class="block h-auto w-full"
    >
      <path :d="ridge" class="fill-nz-bg-2" />
      <path :d="ridge" class="fill-none stroke-nz-line-2" stroke-width="1" />
      <polyline :points="trail" class="fill-none stroke-nz-text/25" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round" />

      <g v-for="(flag, i) in flags" :key="flag.tier" :style="{ '--tier': flag.tint ?? undefined }">
        <!-- Cairn, pole and banner: the same milestone at every tier, tinted once it is reached. -->
        <ellipse :cx="flag.x" :cy="flag.y + 2" rx="7" ry="2.5" class="fill-nz-line-2" />
        <line :x1="flag.x" :y1="flag.y" :x2="flag.x" :y2="flag.y - 22" class="stroke-nz-text-2" stroke-width="1.5" />
        <path
          :d="`M ${flag.x} ${flag.y - 22} L ${flag.x + 16} ${flag.y - 17.5} L ${flag.x} ${flag.y - 13} Z`"
          :class="i <= reachedTier ? 'fill-[var(--tier,var(--tier-none))]' : 'fill-nz-panel-2 stroke-nz-line-2'"
          stroke-width="1"
        />
        <text
          :x="flag.x < WIDTH / 2 ? flag.x - 10 : flag.x + 22"
          :y="flag.y - 14"
          :text-anchor="flag.x < WIDTH / 2 ? 'end' : 'start'"
          class="nz-label text-[10.5px]"
          :class="i <= reachedTier ? 'fill-nz-text' : 'fill-nz-muted'"
        >{{ flag.label }}</text>
      </g>

      <g v-if="start">
        <circle :cx="start.x" :cy="start.y" r="3" class="fill-nz-panel stroke-nz-muted" stroke-width="1.5" />
      </g>
      <g v-if="peak">
        <path :d="`M ${peak.x - 5} ${peak.y + 4} L ${peak.x} ${peak.y - 5} L ${peak.x + 5} ${peak.y + 4} Z`" class="fill-nz-gold" />
      </g>
      <g v-if="here && hereShown" class="nz-here" :style="{ transform: `translate(${hereShown.x}px, ${hereShown.y}px)` }">
        <circle r="7" class="nz-here-ring fill-none stroke-nz-red" stroke-width="2" />
        <circle r="5.5" class="fill-nz-red stroke-nz-white" stroke-width="2" />
      </g>
    </svg>
    <figcaption class="nz-label mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-nz-muted">
      <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-full bg-nz-red" />Vous êtes ici</span>
      <span v-if="peak" class="inline-flex items-center gap-1.5"><Icon name="lucide:triangle" class="size-2.5 text-nz-gold" />Pic de la run</span>
      <span v-if="start" class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-full border border-nz-muted" />Départ</span>
      <span v-if="normal">Normale : rang virtuel</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.nz-here {
  transition: transform var(--d-3) var(--ease-out);
}

/* The standalone app's position pin rings outward. */
.nz-here-ring {
  transform-box: fill-box;
  transform-origin: center;
  animation: nz-here-ring 1.8s ease-out infinite;
}

@keyframes nz-here-ring {
  from { opacity: 0.9; scale: 1; }
  to { opacity: 0; scale: 2.6; }
}
</style>
