<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import DesktopChampIcon from '~/components/desktop/DesktopChampIcon.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopStatus } from '~/lib/types/desktop'
import type { LoLMasteryDto } from '~/lib/types'
import { formatQueue } from '~/lib/utils/lol'
import { desktopMoment, desktopPhaseLabel, formatWait } from '~/utils/desktop'
import { riotIdKey } from '~/utils/desktop-crew'
import type { CrewRef } from '~/utils/desktop-crew'
import { roleLabel } from '~/utils/lol-role'

const DesktopChampSelect = defineAsyncComponent(() => import('~/components/desktop/DesktopChampSelect.vue'))
const DesktopInGame = defineAsyncComponent(() => import('~/components/desktop/DesktopInGame.vue'))

/**
 * « Maintenant »: what the client is doing, phase by phase. Closed, in the client, a lobby, a queue, a champion
 * select, a game, its end. An app before 1.5.0 gives only the phase and the game in progress: each moment then
 * says the phase and nothing it cannot know.
 */
const props = defineProps<{
  status: DesktopStatus
  table: DdragonChampions | null
  crew: Map<string, CrewRef>
  mastery: LoLMasteryDto | null
  /** The JungleDiff account behind the client's, for the end-of-game link. */
  playerId: number | null
}>()

const desktop = useDesktopClient()

const moment = computed(() => desktopMoment(props.status))
const phaseLabel = computed(() => (moment.value === 'closed' ? 'Client fermé' : desktopPhaseLabel(props.status.phase)))


// --- Lobby ---------------------------------------------------------------------------------------------

const lobby = computed(() => {
  const value = props.status.lobby
  if (!value) return null
  return {
    queue: value.queueId != null ? formatQueue(value.queueId) : null,
    members: value.members.map((member, index) => {
      const key = riotIdKey(member.riotId)
      const crew = key ? props.crew.get(key) ?? null : null
      return {
        key: `${member.riotId ?? 'hidden'}-${index}`,
        name: member.me ? 'Toi' : crew?.nickname ?? member.riotId?.split('#')[0] ?? 'Joueur',
        crew: !member.me && crew != null,
        leader: member.leader,
        positions: member.positions.map(position => (position === 'FILL' ? 'Rempli' : roleLabel(position) || position)).join(' · '),
      }
    }),
  }
})

// --- Queue ---------------------------------------------------------------------------------------------

const queue = computed(() => props.status.queue ?? null)
const readyLabel = computed(() => {
  const check = queue.value?.readyCheck
  if (!check) return null
  if (check.response === 'Accepted') return 'Partie acceptée, en attente des autres'
  if (check.response === 'Declined') return 'Partie refusée'
  return 'Partie trouvée : accepte-la dans le client'
})

// --- End of game ---------------------------------------------------------------------------------------

const endOfGame = computed(() => props.status.endOfGame ?? null)
const endMatchId = computed(() => {
  const platform = props.status.summoner?.platformId
  return endOfGame.value && platform ? `${platform}_${endOfGame.value.gameId}` : null
})
/** The game's import, as the relay log tells it. */
const imported = computed(() => {
  const matchId = endMatchId.value
  if (!matchId) return false
  return desktop.relayLog.value.some(entry => entry.outcome === 'done' && entry.item.kind === 'game-ended' && entry.item.matchId === matchId)
})
const endLink = computed(() => (imported.value && endMatchId.value && props.playerId != null ? `/game/${endMatchId.value}/${props.playerId}` : null))
const endDuration = computed(() => (endOfGame.value ? `${Math.round(endOfGame.value.durationSeconds / 60)} min` : null))

</script>

<template>
  <UiPanel heading-tag="h2" title="Maintenant" title-id="desktop-now" :meta="phaseLabel" class="@container">
    <div class="px-4 pb-4">
      <!-- Closed -->
      <p v-if="moment === 'closed'" class="type-body m-0 max-w-[60ch] text-ink-2">
        Lance League of Legends : l'application le détecte toute seule, sans rien à configurer. Tes parties
        s'importent dès leur fin, et ce que le client sait apparaît ici.
      </p>

      <!-- In the client, nothing going on -->
      <p v-else-if="moment === 'idle'" class="type-body m-0 max-w-[60ch] text-ink-2">
        Rien en cours. Lance une file : le salon, la recherche et la sélection s'afficheront ici.
      </p>

      <!-- Lobby -->
      <template v-else-if="moment === 'lobby'">
        <div v-if="lobby" class="grid gap-2">
          <p v-if="lobby.queue" class="type-small m-0 text-ink-2">{{ lobby.queue }}</p>
          <ul class="m-0 grid list-none gap-1.5 p-0 @min-[560px]:grid-cols-2">
            <li v-for="member in lobby.members" :key="member.key" class="flex items-center justify-between gap-3 rounded-3 border border-line px-3 py-2">
              <span class="flex min-w-0 items-center gap-2">
                <Icon v-if="member.leader" name="lucide:crown" class="size-3.5 shrink-0 text-ink-3" aria-label="Chef du salon" />
                <strong class="truncate text-[0.8125rem] font-semibold text-ink">{{ member.name }}</strong>
                <span v-if="member.crew" class="inline-flex h-5 items-center rounded-1 bg-canopy-soft px-1.5 text-[11px] font-[650] text-ink">Crew</span>
              </span>
              <span v-if="member.positions" class="type-mono shrink-0 text-ink-3">{{ member.positions }}</span>
            </li>
          </ul>
        </div>
        <p v-else class="type-body m-0 text-ink-2">Dans un salon. Le détail du salon arrive avec l'application 1.5.0.</p>
      </template>

      <!-- Queue -->
      <template v-else-if="moment === 'queue'">
        <div v-if="queue" class="grid gap-3">
          <div v-if="queue.penaltySeconds > 0" class="rounded-3 border border-line bg-loss-soft px-3.5 py-2.5 text-[0.8125rem] text-loss-ink" role="status">
            Pénalité de départ : la recherche commence dans {{ formatWait(queue.penaltySeconds) }}.
          </div>
          <div class="flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <p class="m-0 flex flex-col">
              <span class="type-label text-ink-3">En file depuis</span>
              <span class="fig text-[1.75rem] text-ink">{{ formatWait(queue.secondsInQueue) }}</span>
            </p>
            <p v-if="queue.estimatedSeconds" class="m-0 flex flex-col">
              <span class="type-label text-ink-3">Estimation</span>
              <span class="fig text-[1.75rem] text-ink-2">{{ formatWait(queue.estimatedSeconds) }}</span>
            </p>
          </div>
          <p v-if="readyLabel" class="m-0 flex items-center gap-2 text-[0.875rem] font-semibold text-ink" role="status">
            <UiStatusDot :tone="queue.readyCheck?.response === 'Declined' ? 'idle' : 'live'" />
            {{ readyLabel }}
          </p>
        </div>
        <p v-else class="type-body m-0 text-ink-2">{{ phaseLabel }}.</p>
      </template>

      <!-- Champion select -->
      <template v-else-if="moment === 'select'">
        <DesktopChampSelect v-if="status.champSelect" :select="status.champSelect" :table="table" :crew="crew" :mastery="mastery" />
        <p v-else class="type-body m-0 text-ink-2">Sélection en cours. Le détail arrive avec l'application 1.5.0.</p>
      </template>

      <!-- Game -->
      <DesktopInGame v-else-if="moment === 'game'" :live="status.live" :stats="status.liveStats ?? null" :table="table" />

      <!-- End of game -->
      <template v-else>
        <div v-if="endOfGame" class="flex flex-wrap items-center gap-4">
          <DesktopChampIcon :champion-id="endOfGame.championId" :table="table" size="lg" />
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <p class="m-0 flex flex-wrap items-center gap-2">
              <span
                v-if="endOfGame.win != null"
                class="inline-flex h-6 items-center rounded-1 px-2 text-[12px] font-[650]"
                :class="endOfGame.win ? 'bg-win-soft text-win-ink' : 'bg-loss-soft text-loss-ink'"
              >
                {{ endOfGame.win ? 'Victoire' : 'Défaite' }}
              </span>
              <span class="fig text-[1.25rem] text-ink">{{ endOfGame.kills }}/{{ endOfGame.deaths }}/{{ endOfGame.assists }}</span>
              <span class="type-mono text-ink-3">{{ endDuration }}</span>
            </p>
            <p v-if="endOfGame.mastery" class="type-small m-0 text-ink-2">
              +{{ endOfGame.mastery.pointsGained.toLocaleString('fr-FR') }} pts de maîtrise
              <template v-if="endOfGame.mastery.leveledUp"> · niveau {{ endOfGame.mastery.level }} atteint</template>
            </p>
          </div>
          <NuxtLink v-if="endLink" :to="endLink" class="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-canopy no-underline hover:underline">
            Voir la partie <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
          </NuxtLink>
          <span v-else class="type-small text-ink-3">Import dans JungleDiff environ 90 s après la fin.</span>
        </div>
        <p v-else class="type-body m-0 text-ink-2">
          Partie terminée. Elle s'importe dans JungleDiff environ 90 secondes après sa fin.
        </p>
      </template>
    </div>
  </UiPanel>
</template>
