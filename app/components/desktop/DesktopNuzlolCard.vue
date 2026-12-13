<script setup lang="ts">
import { computed } from 'vue'
import type { LoLNuzlolRunCardDto } from '~/lib/types'
import { usePatchStore } from '~/stores/patch'
import { getChampionIconUrl } from '~/utils/ddragon'
import { NUZLOL_MODE_LABELS, NUZLOL_STATUS_LABELS, nuzlolLpUnit } from '~/utils/lol-nuzlol'
import { tierLabel } from '~/utils/lol-tier'

/** The account's NuzLoL runs being played, in the site's own look (the NuzLoL skin stays on its pages). */
const props = defineProps<{
  /** `null` while unknown (an account JungleDiff does not follow, or still loading). */
  runs: LoLNuzlolRunCardDto[] | null
}>()

const patchStore = usePatchStore()

const PLAYING = new Set(['starter', 'active', 'paused'])

const rows = computed(() =>
  (props.runs ?? []).filter(run => PLAYING.has(run.status)).map(run => ({
    id: run.id,
    title: `Run #${run.number} · ${NUZLOL_MODE_LABELS[run.mode]}`,
    status: NUZLOL_STATUS_LABELS[run.status],
    rank: run.rank ? `${tierLabel({ tier: run.rank.tier, rank: run.rank.division })} · ${run.rank.lp} ${nuzlolLpUnit(run)}` : null,
    record: `${run.summary.wins} V – ${run.summary.losses} D · ${run.summary.alive} en vie`,
    team: run.team.slice(0, 6).map(champion => ({
      uid: champion.uid,
      name: champion.nickname || champion.name,
      style: patchStore.currentPatch ? { backgroundImage: `url('${getChampionIconUrl(champion.championId, patchStore.currentPatch)}')` } : {},
    })),
  })),
)
</script>

<template>
  <UiPanel heading-tag="h2" title="NuzLoL" title-id="desktop-nuzlol" link-to="/nuzlol" link-text="Toutes les runs">
    <ul v-if="rows.length" class="m-0 list-none p-0">
      <li v-for="row in rows" :key="row.id" class="border-t border-line">
        <NuxtLink :to="`/nuzlol/run/${row.id}`" class="grid gap-2 px-4 py-3 no-underline transition-colors duration-[120ms] ease-out hover:bg-sunken">
          <span class="flex items-baseline justify-between gap-3">
            <strong class="truncate text-[0.875rem] font-[650] text-ink">{{ row.title }}</strong>
            <span class="type-mono shrink-0 text-ink-3">{{ row.status }}</span>
          </span>
          <span class="text-[0.75rem] text-ink-2">
            <template v-if="row.rank">{{ row.rank }} · </template>{{ row.record }}
          </span>
          <span v-if="row.team.length" class="flex gap-1">
            <span
              v-for="champion in row.team"
              :key="champion.uid"
              class="size-7 rounded-1 bg-sunken bg-[length:112%] bg-center"
              :style="champion.style"
              :title="champion.name"
            />
          </span>
        </NuxtLink>
      </li>
    </ul>
    <p v-else class="type-small m-0 px-4 pb-4 text-ink-3">
      {{ runs ? 'Aucune run en cours sur ce compte.' : 'Les runs du compte s\'affichent ici quand JungleDiff le suit.' }}
    </p>
  </UiPanel>
</template>
