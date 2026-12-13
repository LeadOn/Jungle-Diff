<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { desktopFailureText } from '~/composables/useDesktopClientRead'
import { useGameOnLol } from '~/composables/useGameOnLol'
import type { DesktopClientCustomGame, DesktopClientData } from '~/lib/types/desktop'
import { formatQueue } from '~/lib/utils/lol'
import { isAbortError } from '~/lib/types/error'
import { useAuthStore } from '~/stores/auth'
import { formatClock, formatDayMonth } from '~/utils/date'

/**
 * The custom games of the client's history with their state in JungleDiff: stored (with a link), missing
 * (« Importer »), being sent. Riot publishes them nowhere else.
 */
const props = defineProps<{
  client: DesktopClientData
}>()

const desktop = useDesktopClient()
const api = useGameOnLol()
const authStore = useAuthStore()

/** A custom game's state in JungleDiff: unknown until checked, then stored (with a link) or not. */
type GameState =
  | { kind: 'checking' } | { kind: 'stored', link: string | null } | { kind: 'missing' }
  | { kind: 'queued', text?: string } | { kind: 'error', text: string }

const gameStates = ref<Record<string, GameState>>({})
let checks = new AbortController()

const setState = (matchId: string, state: GameState) => {
  gameStates.value = { ...gameStates.value, [matchId]: state }
}

const checkGame = async (game: DesktopClientCustomGame, signal: AbortSignal = checks.signal) => {
  setState(game.matchId, { kind: 'checking' })
  try {
    const stored = await api.getMatch(game.matchId, signal)
    // The API answers 204 for a match it does not have.
    if (!stored?.matchId) {
      setState(game.matchId, { kind: 'missing' })
      return
    }
    // By Riot ID: the client's PUUID is not the one JungleDiff stores (see the API's account resolver).
    const riotId = props.client.account?.riotId?.toLowerCase()
    const me = riotId
      ? stored.leagueOfLegendsGameParticipants.find(
          participant => `${participant.riotIdGameName}#${participant.riotIdTagLine}`.toLowerCase() === riotId,
        )
      : undefined
    setState(game.matchId, { kind: 'stored', link: me?.playerId != null ? `/game/${game.matchId}/${me.playerId}` : null })
  } catch (failure) {
    if (isAbortError(failure)) return
    setState(game.matchId, { kind: 'error', text: 'JungleDiff n\'a pas répondu' })
  }
}

// Each new read of the client checks its games again; the checks of the previous read are cancelled.
watch(() => props.client, async (client) => {
  checks.abort()
  checks = new AbortController()
  const signal = checks.signal
  gameStates.value = {}
  for (const game of client.customGames) {
    if (signal.aborted) return
    await checkGame(game, signal)
  }
}, { immediate: true })

onBeforeUnmount(() => checks.abort())

const importGame = async (game: DesktopClientCustomGame) => {
  setState(game.matchId, { kind: 'queued' })
  try {
    await desktop.importCustomGame(game.gameId)
    await desktop.drain()
  } catch (failure) {
    setState(game.matchId, { kind: 'error', text: desktopFailureText(failure) })
  }
}

// A relayed custom game (imported here, or at the end of one) is checked again.
watch(desktop.relayLog, (entries, previous) => {
  const seen = new Set(previous?.map(entry => `${entry.item.id}-${entry.at}`))
  for (const entry of entries) {
    const item = entry.item
    if (seen.has(`${item.id}-${entry.at}`) || item.kind !== 'custom-game') continue
    const game = props.client.customGames.find(candidate => candidate.matchId === item.matchId)
    if (!game) continue
    if (entry.outcome === 'done') void checkGame(game)
    else if (entry.outcome === 'refused') setState(game.matchId, { kind: 'error', text: entry.detail })
    else setState(game.matchId, { kind: 'queued', text: `Nouvel essai bientôt : ${entry.detail}` })
  }
})

const rows = computed(() =>
  props.client.customGames.map((game) => {
    const queue = formatQueue(game.queueId)
    return {
      game,
      title: game.championName || `Champion ${game.championId}`,
      icon: game.championAlias ? `https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/${game.championAlias}_0.jpg` : null,
      meta: `${queue.startsWith('Queue ') ? 'Personnalisée' : queue} · ${formatDayMonth(game.createdAt)} ${formatClock(game.createdAt)} · ${Math.round(game.durationSeconds / 60)} min`,
      kda: `${game.kills}/${game.deaths}/${game.assists}`,
      state: gameStates.value[game.matchId] ?? { kind: 'checking' as const },
    }
  }),
)
</script>

<template>
  <UiPanel heading-tag="h3" title="Parties personnalisées" :meta="`${client.historyDepth} dernières parties du client`">
    <div class="flex flex-col gap-2 px-4 pb-4">
      <p class="type-small m-0 text-ink-3">
        Riot ne publie les parties personnalisées nulle part : seul le client les a. Celles d'une 5v5 du
        crew s'importent dans JungleDiff, timeline comprise.
      </p>
      <ul v-if="rows.length" class="m-0 grid list-none gap-2 p-0">
        <li
          v-for="row in rows"
          :key="row.game.matchId"
          class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-3 border border-line px-3 py-2.5"
        >
          <img v-if="row.icon" :src="row.icon" alt="" class="size-9 rounded-2 object-cover">
          <span v-else class="size-9 rounded-2 bg-sunken" />
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="flex items-center gap-2">
              <strong class="truncate text-[0.8125rem] font-semibold text-ink">{{ row.title }}</strong>
              <span class="inline-flex h-5 items-center rounded-1 px-1.5 text-[11px] font-[650]" :class="row.game.win ? 'bg-win-soft text-win-ink' : 'bg-loss-soft text-loss-ink'">
                {{ row.game.win ? 'Victoire' : 'Défaite' }}
              </span>
              <span class="type-mono text-ink-2">{{ row.kda }}</span>
            </span>
            <span class="type-mono truncate text-ink-3">{{ row.meta }}</span>
          </span>
          <span class="flex shrink-0 items-center justify-end">
            <span v-if="row.state.kind === 'checking'" class="type-small text-ink-3">Vérification…</span>
            <NuxtLink
              v-else-if="row.state.kind === 'stored' && row.state.link"
              :to="row.state.link"
              class="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-canopy no-underline hover:underline"
            >
              Voir la partie <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
            </NuxtLink>
            <span v-else-if="row.state.kind === 'stored'" class="type-small text-ink-2">Dans JungleDiff</span>
            <span v-else-if="row.state.kind === 'queued'" class="type-small max-w-[240px] text-right text-ink-2">{{ row.state.text ?? 'Envoi en cours…' }}</span>
            <span v-else-if="row.state.kind === 'error'" class="type-small max-w-[240px] text-right text-loss-ink">{{ row.state.text }}</span>
            <UiButton
              v-else
              variant="secondary"
              size="sm"
              :disabled="!authStore.isAuthenticated"
              :title="authStore.isAuthenticated ? undefined : 'Connecte-toi pour importer'"
              @click="importGame(row.game)"
            >
              Importer
            </UiButton>
          </span>
        </li>
      </ul>
      <p v-else class="type-small m-0 text-ink-3">Aucune partie personnalisée complète dans l'historique du client.</p>
    </div>
  </UiPanel>
</template>
