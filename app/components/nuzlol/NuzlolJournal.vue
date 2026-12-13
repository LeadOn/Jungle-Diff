<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { formatClock, formatDayMonth } from '~/utils/date'
import { NUZLOL_MODE_LABELS, nuzlolEventTone, nuzlolLpUnit, nuzlolPlainText } from '~/utils/lol-nuzlol'
import { nuzlolGameNotes } from '~/utils/lol-nuzlol-games'
import { formatSigned } from '~/utils/number'
import { formatQueueShort } from '~/lib/utils/lol'
import { tierLabel } from '~/utils/lol-tier'
import type { LoLNuzlolGameRecord, LoLNuzlolMateDto, LoLNuzlolRunDto } from '~/lib/types'

/**
 * The run's memory: every game the API applied (valid or not, and why), then the journal the
 * engine writes as it goes. Newest first, a page at a time: a long run's whole history is a heavy list, re-read
 * every minute. `focus` (a game's number, from a step clicked on the mountain) shows that game, scrolls to it and
 * marks it.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  focus?: number | null
}>()

const store = useNuzlolStore()

type View = 'games' | 'journal'
const view = ref<View>('games')
const VIEWS = [
  { value: 'games' as const, label: 'Games' },
  { value: 'journal' as const, label: 'Journal' },
]

const FILTERS = [
  { value: 'all', label: 'Tout' },
  { value: 'capture', label: 'Captures' },
  { value: 'death', label: 'Morts' },
  { value: 'level', label: 'Niveaux' },
  { value: 'objective', label: 'Objectifs' },
  { value: 'round', label: 'Rounds' },
  { value: 'build', label: 'Builds' },
  { value: 'trade', label: 'Échanges' },
] as const
const filter = ref<typeof FILTERS[number]['value']>('all')

/** Rows drawn at first, and added by each « Voir plus ». */
const PAGE = 30
const gamesShown = ref(PAGE)
const journalShown = ref(PAGE)
watch(filter, () => { journalShown.value = PAGE })

const version = computed(() => store.meta?.version ?? '')
const gameCount = computed(() => props.dto.run.games.length)
const unit = computed(() => nuzlolLpUnit(props.dto.run))
const games = computed(() => {
  const all = props.dto.run.games
  return all.slice(Math.max(0, all.length - gamesShown.value)).reverse().map(g => ({
    g,
    notes: nuzlolPlainText(nuzlolGameNotes(g).join(' · ')),
    mates: (g.matchId && props.dto.mates?.[g.matchId]) || [],
  }))
})
const gamesHidden = computed(() => gameCount.value - games.value.length)

/** How a mate's game went, for them. */
const mateResult = (m: LoLNuzlolMateDto) => {
  if (!m.valid) return 'ne comptait pas pour sa run'
  if (m.died) return 'mort au combat'
  return m.win ? 'victoire' : 'défaite'
}
const mateRank = (m: LoLNuzlolMateDto) => (m.rank?.tier ? tierLabel({ tier: m.rank.tier, rank: m.rank.division }) : 'Non classé')
const journalAll = computed(() => {
  const all = [...props.dto.run.journal].reverse()
  if (filter.value === 'all') return all
  if (filter.value === 'capture') return all.filter(e => e.type === 'capture' || e.type === 'drop' || e.type === 'egg')
  if (filter.value === 'level') return all.filter(e => e.type === 'level' || e.type === 'evolve' || e.type === 'devolve')
  if (filter.value === 'death') return all.filter(e => e.type === 'death' || e.type === 'devolve')
  return all.filter(e => e.type === filter.value)
})
const journal = computed(() => journalAll.value.slice(0, journalShown.value).map(entry => ({ entry, text: nuzlolPlainText(entry.text) })))
const journalHidden = computed(() => journalAll.value.length - journal.value.length)

const more = (count: number) => `Voir ${Math.min(PAGE, count)} de plus (${count} restante${count > 1 ? 's' : ''})`

const bringIntoView = async () => {
  if (props.focus == null) return
  view.value = 'games'
  // An older game than the page shows: the page grows down to it.
  const behind = gameCount.value - props.dto.run.games.findIndex(g => g.no === props.focus)
  if (behind <= gameCount.value && behind > gamesShown.value) gamesShown.value = behind
  await nextTick()
  const row = document.getElementById(`nz-game-${props.focus}`)
  if (!row) return
  row.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  row.focus({ preventScroll: true })
}
onMounted(bringIntoView)
watch(() => props.focus, bringIntoView)

const resultLabel = (g: LoLNuzlolGameRecord) => {
  if (!g.valid) return 'Hors run'
  return g.win ? 'Victoire' : 'Défaite'
}

</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UiSegmented v-model="view" :options="VIEWS" aria-label="Afficher" />
      <div v-if="view === 'journal'" class="flex flex-wrap gap-1.5">
        <UiPlayerChip v-for="f in FILTERS" :key="f.value" :label="f.label" :active="filter === f.value" @click="filter = f.value" />
      </div>
    </div>

    <template v-if="view === 'games'">
      <UiEmptyState v-if="!games.length" title="Aucune game pour l’instant" description="Les games jouées dans la file de la run apparaissent ici après la synchronisation." :panel="false" />
      <ol v-else class="m-0 flex list-none flex-col overflow-hidden rounded-2 border border-nz-line bg-nz-panel p-0">
        <li
          v-for="{ g, notes: summary, mates } in games"
          :id="`nz-game-${g.no}`"
          :key="g.gameId"
          :tabindex="g.no === focus ? -1 : undefined"
          class="grid scroll-mt-32 outline-none grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-l-[3px] border-b-nz-line px-3.5 py-2.5 transition-colors duration-150 ease-out last:border-b-0 hover:bg-nz-panel-2"
          :class="[!g.valid ? 'border-l-nz-faint opacity-75' : g.win ? 'border-l-nz-gold' : 'border-l-nz-red', g.no === focus ? 'bg-nz-gold/10 shadow-[inset_0_0_0_1px_var(--nz-gold)]' : '']"
        >
          <img v-if="g.championId && version" :src="getChampionIconUrl(g.championId, version)" :alt="g.championName" loading="lazy" class="size-10 rounded-1 border border-nz-line-2">
          <span v-else class="size-10 rounded-1 bg-nz-bg-2" />
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span class="nz-cond text-[17px] tracking-[0.03em] text-nz-text">{{ g.championName }}</span>
              <span v-if="mates.length" class="nz-chip self-center border-nz-teal/50 text-nz-teal">
                <Icon name="lucide:users" class="size-3" aria-hidden="true" />À {{ mates.length + 1 }} nuzlockers
              </span>
              <span class="nz-label text-[10.5px] text-nz-muted">#{{ g.no }} · {{ formatQueueShort(g.queueId) }} · {{ formatDayMonth(g.endedOn) }} {{ formatClock(g.endedOn) }}</span>
            </span>
            <span class="truncate text-[13px] text-nz-text-2">
              <b class="nz-label text-[12px]" :class="!g.valid ? 'text-nz-muted' : g.win ? 'text-nz-gold' : 'text-nz-red-ink'">{{ resultLabel(g) }}</b>
              · {{ g.kills }}/{{ g.deaths }}/{{ g.assists }}
              <template v-if="summary"> · {{ summary }}</template>
            </span>
          </span>
          <span class="flex flex-col items-end gap-1">
            <span
              v-if="g.lpDelta != null"
              class="nz-chip text-[12px]"
              :class="g.lpDelta > 0 ? 'border-nz-green/45 text-nz-green' : g.lpDelta < 0 ? 'border-nz-red/50 text-nz-red-ink' : 'border-nz-line-2 text-nz-text-2'"
            >{{ formatSigned(g.lpDelta) }} {{ unit }}</span>
            <NuxtLink v-if="g.matchId" :to="`/game/${g.matchId}/${dto.player.id}`" class="nz-link nz-label text-[11px]">Partie</NuxtLink>
          </span>
          <ul v-if="mates.length" class="col-span-3 m-0 flex list-none flex-col gap-1.5 border-t border-nz-line p-0 pt-2" :aria-label="`Joué avec ${mates.length} autre${mates.length > 1 ? 's' : ''} run${mates.length > 1 ? 's' : ''}`">
            <li v-for="m in mates" :key="m.runId" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2 border border-nz-line bg-nz-bg-2 px-2.5 py-2">
              <img v-if="m.championId && version" :src="getChampionIconUrl(m.championId, version)" :alt="m.championName" class="size-7 rounded-full border border-nz-line-2">
              <span class="flex min-w-0 flex-col">
                <span class="text-[13px] text-nz-text">
                  <b class="nz-cond text-[15px] tracking-[0.03em]">{{ m.player.nickname }}</b>
                  <span class="text-nz-muted"> · {{ m.ally ? 'avec toi' : 'en face' }} · {{ m.championName }}, {{ mateResult(m) }}</span>
                </span>
                <span class="nz-label text-[10.5px] text-nz-muted">Run #{{ m.number }} · {{ NUZLOL_MODE_LABELS[m.mode] ?? m.mode }} · {{ mateRank(m) }}</span>
              </span>
              <span class="ml-auto flex items-center gap-1" role="group" :aria-label="`Équipe de ${m.player.nickname} aujourd’hui`">
                <template v-for="c in m.team" :key="c.championId + c.nickname">
                  <img
                    v-if="version"
                    :src="getChampionIconUrl(c.championId, version)"
                    :alt="c.nickname || c.name"
                    :title="`${c.nickname || c.name} · niv. ${c.level}${c.shiny ? ' · shiny' : ''}`"
                    class="size-6 rounded-full"
                    :class="c.shiny ? 'ring-2 ring-nz-shiny' : ''"
                  >
                </template>
              </span>
              <NuxtLink :to="`/nuzlol/run/${m.runId}`" class="nz-link nz-label text-[11px]">Voir sa run</NuxtLink>
            </li>
          </ul>
        </li>
      </ol>
      <button v-if="gamesHidden > 0" type="button" class="nz-btn-ghost nz-btn-sm self-start" @click="gamesShown += PAGE">
        <Icon name="lucide:chevron-down" class="size-3.5" aria-hidden="true" />
        {{ more(gamesHidden) }}
      </button>
    </template>

    <template v-else>
      <UiEmptyState v-if="!journal.length" title="Rien à raconter ici" :panel="false" />
      <ol v-else class="m-0 flex list-none flex-col overflow-hidden rounded-2 border border-nz-line bg-nz-panel p-0">
        <li v-for="{ entry, text } in journal" :key="entry.id" class="flex items-center gap-2.5 border-b border-nz-line px-3.5 py-2 last:border-b-0">
          <span class="size-2 shrink-0 rounded-full" :class="nuzlolEventTone(entry.type)" aria-hidden="true" />
          <span class="min-w-0 flex-1 text-[13px] text-nz-text-2">
            {{ text }}<span v-if="entry.gameNo" class="nz-label text-[10.5px] text-nz-muted"> · game {{ entry.gameNo }}</span>
          </span>
          <span class="nz-label shrink-0 text-[10.5px] text-nz-muted">{{ formatDayMonth(entry.on) }} {{ formatClock(entry.on) }}</span>
        </li>
      </ol>
      <button v-if="journalHidden > 0" type="button" class="nz-btn-ghost nz-btn-sm self-start" @click="journalShown += PAGE">
        <Icon name="lucide:chevron-down" class="size-3.5" aria-hidden="true" />
        {{ more(journalHidden) }}
      </button>
    </template>
  </div>
</template>
