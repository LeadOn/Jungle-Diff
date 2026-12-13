<script setup lang="ts">
import { computed } from 'vue'
import DesktopChampIcon from '~/components/desktop/DesktopChampIcon.vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopChampSelect } from '~/lib/types/desktop'
import type { LoLMasteryDto } from '~/lib/types'
import { champSelectView } from '~/utils/desktop-crew'
import type { ChampSelectCellView, CrewRef } from '~/utils/desktop-crew'
import { formatMasteryPoints } from '~/utils/lol-mastery'

/** The champion select as the client shows it, named after the crew, with the player's lane and mastery. */
const props = defineProps<{
  select: DesktopChampSelect
  table: DdragonChampions | null
  crew: Map<string, CrewRef>
  /** The player's mastery, read from Riot by the API (absent while unknown). */
  mastery: LoLMasteryDto | null
}>()

const view = computed(() => champSelectView(props.select, props.crew))

const PHASES: Record<string, string> = {
  PLANNING: 'Intentions',
  BAN_PICK: 'Bannissements et choix',
  FINALIZATION: 'Derniers réglages',
  GAME_STARTING: 'Lancement',
}
const phaseLabel = computed(() => PHASES[props.select.phase ?? ''] ?? 'Sélection')

const championName = (id: number | null) => (id != null ? props.table?.champions[String(id)]?.name ?? `Champion ${id}` : null)

const cellName = (cell: ChampSelectCellView) => cell.crew?.nickname ?? (cell.riotId ? cell.riotId.split('#')[0] : null)

/** The player's mastery on the champion picked or hovered. */
const myMastery = computed(() => {
  const id = view.value.me?.championId
  if (id == null || !props.mastery) return null
  const found = props.mastery.champions.find(champion => champion.championId === id)
  return found ? `Maîtrise ${found.level} · ${formatMasteryPoints(found.points)} pts` : 'Jamais joué selon Riot'
})
</script>

<template>
  <div class="grid gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 flex items-baseline gap-2">
        <strong class="type-title text-ink">{{ phaseLabel }}</strong>
        <span v-if="select.secondsLeft != null" class="fig text-[1.0625rem] text-ink-2">{{ select.secondsLeft }} s</span>
      </p>
      <p v-if="view.me" class="type-small m-0 text-ink-2">
        <template v-if="view.me.positionLabel">Tu joues <strong class="text-ink">{{ view.me.positionLabel }}</strong></template>
        <template v-if="view.me.championId != null">
          {{ view.me.positionLabel ? ' · ' : '' }}{{ view.me.hovering ? 'tu survoles' : 'tu as verrouillé' }}
          <strong class="text-ink">{{ championName(view.me.championId) }}</strong>
        </template>
      </p>
    </div>

    <div class="grid gap-4 @min-[560px]:grid-cols-2">
      <section v-for="side in (['mine', 'theirs'] as const)" :key="side" :aria-label="side === 'mine' ? 'Ton équipe' : 'Équipe adverse'" class="grid content-start gap-1.5">
        <h4 class="type-label m-0 text-ink-3">{{ side === 'mine' ? 'Ton équipe' : 'En face' }}</h4>
        <ul class="m-0 grid list-none gap-1.5 p-0">
          <li
            v-for="cell in (side === 'mine' ? view.myTeam : view.theirTeam)"
            :key="cell.cellId"
            class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-3 border px-2.5 py-2"
            :class="cell.me ? 'border-line-strong bg-sunken' : 'border-line'"
          >
            <DesktopChampIcon :champion-id="cell.championId" :table="table" :dim="cell.hovering" />
            <span class="flex min-w-0 flex-col gap-px">
              <span class="truncate text-[0.8125rem] font-semibold" :class="cell.championId != null ? 'text-ink' : 'text-ink-3'">
                {{ championName(cell.championId) ?? (cell.hovering ? '' : 'Pas encore choisi') }}<span v-if="cell.hovering" class="font-normal text-ink-3"> · survole</span>
              </span>
              <span class="truncate text-[0.75rem] text-ink-3">
                <template v-if="cell.me">Toi</template>
                <template v-else-if="cellName(cell)">{{ cellName(cell) }}</template>
                <template v-else>Joueur masqué</template>
              </span>
            </span>
            <span class="flex items-center gap-1.5">
              <span v-if="cell.crew && !cell.me" class="inline-flex h-5 items-center rounded-1 bg-canopy-soft px-1.5 text-[11px] font-[650] text-ink">Crew</span>
              <span v-if="cell.positionLabel" class="type-mono text-ink-3">{{ cell.positionLabel }}</span>
            </span>
          </li>
        </ul>
        <div v-if="(side === 'mine' ? view.bans.mine : view.bans.theirs).length" class="flex flex-wrap items-center gap-1.5 pt-1">
          <span class="type-label text-ink-3">Bannis</span>
          <DesktopChampIcon
            v-for="id in (side === 'mine' ? view.bans.mine : view.bans.theirs)"
            :key="id"
            :champion-id="id"
            :table="table"
            size="sm"
            banned
          />
        </div>
      </section>
    </div>

    <dl class="m-0 grid gap-3 border-t border-line pt-3 @min-[560px]:grid-cols-3">
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="type-label text-ink-3">Ton champion</dt>
        <dd class="m-0 text-[0.8125rem] text-ink">{{ myMastery ?? (view.me?.championId != null ? 'Maîtrise inconnue' : '—') }}</dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="type-label text-ink-3">Face à toi</dt>
        <dd class="m-0 text-[0.8125rem] text-ink">
          {{ view.laneOpponent?.championId != null ? championName(view.laneOpponent.championId) : 'Pas encore connu' }}
        </dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="type-label text-ink-3">Ton jungler</dt>
        <dd class="m-0 truncate text-[0.8125rem] text-ink">
          <template v-if="view.me?.position === 'JUNGLE'">C'est toi</template>
          <template v-else-if="view.allyJungler">
            {{ championName(view.allyJungler.championId) ?? 'Pas encore choisi' }}<template v-if="view.allyJungler.crew"> · {{ view.allyJungler.crew.nickname }}</template>
          </template>
          <template v-else>Pas de rôle annoncé</template>
        </dd>
      </div>
    </dl>
  </div>
</template>
