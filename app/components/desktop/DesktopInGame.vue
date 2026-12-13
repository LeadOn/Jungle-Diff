<script setup lang="ts">
import { computed } from 'vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopLiveStats, DesktopTeamScore } from '~/lib/types/desktop'
import type { LoLNuzlolLiveRequestDto } from '~/lib/types'
import { formatQueue } from '~/lib/utils/lol'
import { getChampionIconUrl, getItemIconUrl } from '~/utils/ddragon'
import { formatGameClock } from '~/utils/desktop'

/**
 * The game in progress: the champion, the clock and the items (every app), the scoreboard from app 1.5.0. In a
 * custom game the app reads nothing (`live` is null): only the phase is known.
 */
const props = defineProps<{
  live: LoLNuzlolLiveRequestDto | null
  stats: DesktopLiveStats | null
  table: DdragonChampions | null
}>()

const version = computed(() => props.table?.version ?? null)

const championStyle = computed(() =>
  props.live && version.value ? { backgroundImage: `url('${getChampionIconUrl(props.live.championId, version.value)}')` } : {})
const championName = computed(() => {
  const id = props.live?.championId
  if (!id || !props.table) return id ?? null
  return Object.values(props.table.champions).find(champion => champion.id === id)?.name ?? id
})

const items = computed(() => (props.live?.items ?? []).map(id => ({ id, url: version.value ? getItemIconUrl(id, version.value) : null })))

const creepsPerMinute = computed(() => {
  if (!props.stats || !props.live || props.live.gameTime < 60) return null
  return (props.stats.creepScore / (props.live.gameTime / 60)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
})

const SCORE_ROWS: { key: keyof DesktopTeamScore, label: string }[] = [
  { key: 'kills', label: 'Éliminations' },
  { key: 'towers', label: 'Tours' },
  { key: 'dragons', label: 'Dragons' },
  { key: 'heralds', label: 'Hérauts' },
  { key: 'barons', label: 'Barons' },
]

const scoreRows = computed(() => {
  const stats = props.stats
  if (!stats) return []
  return SCORE_ROWS.map(({ key, label }) => {
    const mine = stats.myTeam[key]
    const theirs = stats.theirTeam[key]
    const total = mine + theirs
    return { key, label, mine, theirs, share: total ? Math.round((mine / total) * 100) : 50 }
  })
})
</script>

<template>
  <div v-if="live" class="grid gap-4">
    <div class="flex flex-wrap items-center gap-4">
      <span class="size-14 shrink-0 rounded-3 bg-sunken bg-[length:112%] bg-center" :style="championStyle" aria-hidden="true" />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong class="type-title truncate text-ink">{{ championName }}</strong>
        <span class="type-mono text-ink-3">
          {{ formatGameClock(live.gameTime) }}<template v-if="live.queueId != null"> · {{ formatQueue(live.queueId) }}</template>
        </span>
      </div>
      <dl v-if="stats" class="m-0 flex flex-wrap gap-x-5 gap-y-2">
        <div class="flex flex-col">
          <dt class="type-label text-ink-3">KDA</dt>
          <dd class="fig m-0 text-[1.25rem] text-ink">{{ stats.kills }}/{{ stats.deaths }}/{{ stats.assists }}</dd>
        </div>
        <div class="flex flex-col">
          <dt class="type-label text-ink-3">Sbires</dt>
          <dd class="fig m-0 text-[1.25rem] text-ink">
            {{ stats.creepScore }}<span v-if="creepsPerMinute" class="text-[0.8125rem] text-ink-3"> · {{ creepsPerMinute }}/min</span>
          </dd>
        </div>
        <div class="flex flex-col">
          <dt class="type-label text-ink-3">Niveau</dt>
          <dd class="fig m-0 text-[1.25rem] text-ink">{{ stats.level }}</dd>
        </div>
        <div class="flex flex-col">
          <dt class="type-label text-ink-3">Or</dt>
          <dd class="fig m-0 text-[1.25rem] text-ink">{{ stats.gold.toLocaleString('fr-FR') }}</dd>
        </div>
      </dl>
    </div>

    <ul v-if="items.length" class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Objets">
      <li v-for="(item, index) in items" :key="`${item.id}-${index}`">
        <img v-if="item.url" :src="item.url" :alt="`Objet ${item.id}`" class="size-8 rounded-1 bg-sunken" loading="lazy">
      </li>
    </ul>

    <div v-if="scoreRows.length" class="grid gap-2 border-t border-line pt-3">
      <p class="type-label m-0 flex justify-between text-ink-3">
        <span>Ton équipe</span><span>En face</span>
      </p>
      <div v-for="row in scoreRows" :key="row.key" class="grid grid-cols-[2rem_minmax(0,1fr)_2rem] items-center gap-2.5">
        <span class="fig text-[0.9375rem] text-side-blue-ink">{{ row.mine }}</span>
        <span class="flex flex-col gap-1">
          <span class="text-center text-[0.75rem] text-ink-3">{{ row.label }}</span>
          <span class="flex h-1.5 overflow-hidden rounded-full bg-side-red-soft" aria-hidden="true">
            <span class="h-full bg-side-blue" :style="{ width: `${row.share}%` }" />
          </span>
        </span>
        <span class="fig text-right text-[0.9375rem] text-side-red-ink">{{ row.theirs }}</span>
      </div>
    </div>
    <p v-else class="type-small m-0 text-ink-3">
      Le tableau des scores arrive avec l'application 1.5.0.
    </p>
  </div>
  <p v-else class="type-body m-0 text-ink-2">
    Partie en cours. Une partie personnalisée ne se suit pas en direct : elle s'importe à sa fin.
  </p>
</template>
