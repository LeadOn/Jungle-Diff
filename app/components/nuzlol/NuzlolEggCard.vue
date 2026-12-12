<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl, getItemIconUrl } from '~/utils/ddragon'
import { nuzlolRoleLabel } from '~/utils/lol-nuzlol'
import type { LoLNuzlolEgg, LoLNuzlolRunState } from '~/lib/types'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * A fusion egg: its two parents, what may hatch from it (a champion sharing a parent's main position or
 * region, not yet in the run) and the goals that hatch it.
 */
const props = withDefaults(defineProps<{
  egg: LoLNuzlolEgg
  run: LoLNuzlolRunState
  /** How many possible champions to show before "+N". */
  poolShown?: number
}>(), {
  poolShown: 14,
})

const store = useNuzlolStore()

const RARITY_LABELS: Record<string, string> = { common: 'Parents tirés', rare: 'Un parent choisi', legend: 'Parents choisis' }

const version = computed(() => store.meta?.version ?? '')
const byKey = computed(() => new Map((store.meta?.champions ?? []).map(c => [c.key, c])))
const owned = computed(() => new Set(props.run.champions.map(c => c.key)))

/** The pool as it stands: champions who joined the run since the egg was laid are out. */
const pool = computed(() => props.egg.pool
  .filter(k => !owned.value.has(k))
  .map(k => byKey.value.get(k))
  .filter((c): c is NonNullable<typeof c> => !!c))
const poolHead = computed(() => pool.value.slice(0, props.poolShown))
const poolRest = computed(() => Math.max(0, pool.value.length - props.poolShown))

const traits = computed(() => [...props.egg.roles.map(nuzlolRoleLabel), ...props.egg.regions].filter(Boolean).join(' · '))
const parentOf = (uid: string) => props.run.champions.find(c => c.uid === uid)
const done = computed(() => props.egg.goals.filter(g => g.done).length)
</script>

<template>
  <article class="nz-panel flex flex-col gap-3.5 p-4">
    <header class="flex items-baseline justify-between gap-2">
      <span class="nz-cond flex items-center gap-2 text-[20px] tracking-[0.02em]"><Icon name="lucide:egg" class="nz-wobble size-5 text-nz-gold-2" aria-hidden="true" />{{ egg.name }}</span>
      <span class="nz-label text-nz-gold">{{ RARITY_LABELS[egg.rarity] ?? egg.rarity }}</span>
    </header>

    <div v-if="egg.parents.length" class="flex items-center gap-2">
      <template v-for="(parent, i) in egg.parents" :key="parent.uid">
        <span v-if="i > 0" aria-hidden="true" class="nz-cond text-[22px] text-nz-gold">×</span>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <NuzlolPortrait
            :champion-id="parent.championId"
            :skin-num="parentOf(parent.uid)?.skinNum ?? 0"
            :name="parent.name"
            :status="parentOf(parent.uid)?.status ?? 'alive'"
            size="sm"
            class="!w-[52px]"
          />
          <span class="flex min-w-0 flex-col">
            <span class="nz-cond truncate text-[16px]">{{ parent.name }}</span>
            <span class="truncate text-[12px] text-nz-muted">
              {{ [nuzlolRoleLabel(parent.role), parent.regionName].filter(Boolean).join(' · ') || '—' }}
            </span>
            <span class="nz-label text-[10px] text-nz-gold-2">{{ parent.how === 'chosen' ? 'Choisi' : 'Tiré au sort' }}</span>
          </span>
        </div>
      </template>
    </div>

    <div v-if="egg.status === 'incubating' && egg.pool.length" class="flex flex-col gap-1.5">
      <p class="m-0 text-[13px] text-nz-text-2">
        Peut éclore : <b class="font-semibold text-nz-text">{{ traits || 'poste ou région des parents' }}</b>
        <span class="text-nz-muted"> — {{ pool.length }} champion{{ pool.length > 1 ? 's' : '' }}</span>
      </p>
      <ul class="m-0 flex list-none flex-wrap gap-1 p-0">
        <li v-for="c in poolHead" :key="c.key">
          <img v-if="version" :src="getChampionIconUrl(c.id, version)" :alt="c.name" :title="c.name" class="size-7 rounded-1 border border-nz-line-2" loading="lazy">
        </li>
        <li v-if="poolRest" class="nz-num inline-flex h-7 items-center px-1 text-[14px] text-nz-muted">+{{ poolRest }}</li>
      </ul>
    </div>

    <div class="flex flex-col gap-2">
      <span class="nz-label text-nz-muted">Défis <b class="text-nz-text">{{ done }}/{{ egg.goals.length }}</b></span>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li v-for="(goal, i) in egg.goals" :key="i" class="flex flex-col gap-1">
          <span class="flex items-center justify-between gap-2 text-[13px]">
            <span class="flex min-w-0 items-center gap-1.5" :class="goal.done ? 'text-nz-green' : 'text-nz-text-2'">
              <Icon :name="goal.done ? 'lucide:check' : 'lucide:circle'" class="size-3.5 shrink-0" :class="goal.done ? 'text-nz-green' : 'text-nz-faint'" aria-hidden="true" />
              <span class="sr-only">{{ goal.done ? 'Atteint : ' : 'À faire : ' }}</span>
              <img v-if="goal.item && version" :src="getItemIconUrl(goal.item, version)" alt="" class="size-5 rounded-1">
              <span>{{ goal.label }}</span>
            </span>
            <span class="nz-num shrink-0 text-[14px] text-nz-muted">{{ Math.min(goal.progress, goal.target) }}/{{ goal.target }}</span>
          </span>
          <span class="h-1.5 overflow-hidden rounded-full border border-nz-line bg-nz-bg-2">
            <span class="block h-full rounded-full bg-gradient-to-r from-nz-gold/50 to-nz-gold transition-[width] duration-200 ease-out" :style="{ width: `${Math.min(100, (goal.progress / Math.max(1, goal.target)) * 100)}%` }" />
          </span>
        </li>
      </ul>
    </div>
  </article>
</template>

<style scoped>
/* The standalone app's egg rocks now and then. */
.nz-wobble {
  transform-origin: 50% 90%;
  animation: nz-wobble 2.4s ease-in-out infinite;
}

@keyframes nz-wobble {
  0%, 70%, 100% { transform: rotate(0); }
  76% { transform: rotate(-9deg); }
  82% { transform: rotate(8deg); }
  88% { transform: rotate(-5deg); }
  94% { transform: rotate(3deg); }
}
</style>
