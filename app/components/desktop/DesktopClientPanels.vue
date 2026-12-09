<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import LolRankEmblem from '~/components/lol/LolRankEmblem.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useGameOnLol } from '~/composables/useGameOnLol'
import type { DesktopClientCustomGame, DesktopClientData } from '~/lib/types/desktop'
import { formatQueue } from '~/lib/utils/lol'
import { isAbortError } from '~/lib/types/error'
import { useAuthStore } from '~/stores/auth'
import { formatClock, formatDayMonth, timeAgo } from '~/utils/date'
import { nuzlolLoadingArt } from '~/utils/lol-nuzlol'
import { tierLabel } from '~/utils/lol-tier'

/**
 * What the League client knows, read on demand from the desktop app (`desktop_client_data`): ranks,
 * owned skins, and the custom games of its history with their state in JungleDiff. Only mounted inside
 * the app while the client is connected (see `/desktop`).
 */

const desktop = useDesktopClient()
const api = useGameOnLol()
const authStore = useAuthStore()

const data = shallowRef<DesktopClientData | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const readAt = ref<number | null>(null)
const now = ref(Date.now())

const message = (failure: unknown): string =>
  typeof failure === 'string' ? failure : failure instanceof Error ? failure.message : 'Le client n\'a pas répondu.'

// Every read supersedes the one before: an older answer arriving late (a double click, an account switch)
// is dropped, and the custom game checks of the previous read are cancelled.
let readSeq = 0
let checks = new AbortController()

const load = async () => {
  const seq = ++readSeq
  checks.abort()
  checks = new AbortController()
  loading.value = true
  error.value = null
  try {
    const read = await desktop.readClientData()
    if (seq !== readSeq) return
    data.value = read
    gameStates.value = {}
    readAt.value = Date.now()
    void checkCustomGames(checks.signal)
  } catch (failure) {
    if (seq === readSeq) error.value = message(failure)
  } finally {
    if (seq === readSeq) loading.value = false
  }
}

// --- Ranks -----------------------------------------------------------------------------------------

const QUEUE_NAMES = { RANKED_SOLO_5x5: 'Solo/Duo', RANKED_FLEX_SR: 'Flex' } as const

const ranks = computed(() =>
  (data.value?.ranked ?? []).map((queue) => {
    const games = queue.wins + queue.losses
    return {
      key: queue.queueType,
      name: QUEUE_NAMES[queue.queueType],
      label: queue.tier ? `${tierLabel({ tier: queue.tier, rank: queue.division })} · ${queue.leaguePoints} LP` : 'Non classé',
      rank: { tier: queue.tier, rank: queue.division, leaguePoints: queue.leaguePoints },
      record: games ? `${queue.wins} V – ${queue.losses} D · ${Math.round((queue.wins / games) * 100)} %` : 'Aucune partie',
      provisional: queue.provisionalGamesRemaining,
    }
  }),
)

// --- Skins -----------------------------------------------------------------------------------------

const SKINS_PREVIEW = 48

// Data Dragon lags behind the client by a patch: a skin released since has no art yet.
const brokenArt = ref(new Set<number>())
const markBroken = (id: number) => {
  brokenArt.value = new Set(brokenArt.value).add(id)
}
const skinQuery = ref('')
const showAllSkins = ref(false)

const normalise = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const skinCount = computed(() => (data.value?.skins ?? []).reduce((sum, champion) => sum + champion.skins.length, 0))

const skinTiles = computed(() => {
  const query = normalise(skinQuery.value.trim())
  const tiles = (data.value?.skins ?? []).flatMap((champion) =>
    champion.skins.map((skin) => ({
      id: skin.id,
      name: skin.name,
      champion: champion.championName,
      art: nuzlolLoadingArt(champion.championAlias, skin.num),
      haystack: normalise(`${skin.name} ${champion.championName}`),
    })),
  )
  return query ? tiles.filter((tile) => tile.haystack.includes(query)) : tiles
})

const visibleTiles = computed(() =>
  showAllSkins.value || skinQuery.value.trim() ? skinTiles.value : skinTiles.value.slice(0, SKINS_PREVIEW),
)

// --- Custom games ----------------------------------------------------------------------------------

/** A custom game's state in JungleDiff: unknown until checked, then stored (with a link) or not. */
type GameState =
  | { kind: 'checking' } | { kind: 'stored', link: string | null } | { kind: 'missing' }
  | { kind: 'queued', text?: string } | { kind: 'error', text: string }

const gameStates = ref<Record<string, GameState>>({})

const checkGame = async (game: DesktopClientCustomGame, signal: AbortSignal = checks.signal) => {
  gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'checking' } }
  try {
    const stored = await api.getMatch(game.matchId, signal)
    // The API answers 204 for a match it does not have.
    if (!stored?.matchId) {
      gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'missing' } }
      return
    }
    // By Riot ID: the client's PUUID is not the one JungleDiff stores (see the API's account resolver).
    const riotId = data.value?.account?.riotId?.toLowerCase()
    const me = riotId
      ? stored.leagueOfLegendsGameParticipants.find(
          (participant) => `${participant.riotIdGameName}#${participant.riotIdTagLine}`.toLowerCase() === riotId,
        )
      : undefined
    const link = me?.playerId != null ? `/game/${game.matchId}/${me.playerId}` : null
    gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'stored', link } }
  } catch (failure) {
    if (isAbortError(failure)) return
    gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'error', text: 'JungleDiff n\'a pas répondu' } }
  }
}

const checkCustomGames = async (signal: AbortSignal) => {
  for (const game of data.value?.customGames ?? []) {
    if (signal.aborted) return
    await checkGame(game, signal)
  }
}

const importGame = async (game: DesktopClientCustomGame) => {
  gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'queued' } }
  try {
    await desktop.importCustomGame(game.gameId)
    await desktop.drain()
  } catch (failure) {
    gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'error', text: message(failure) } }
  }
}

// A relayed custom game (imported here, or at the end of one) is checked again.
watch(desktop.relayLog, (entries, previous) => {
  const seen = new Set(previous?.map((entry) => `${entry.item.id}-${entry.at}`))
  for (const entry of entries) {
    const item = entry.item
    if (seen.has(`${item.id}-${entry.at}`) || item.kind !== 'custom-game') continue
    const game = data.value?.customGames.find((candidate) => candidate.matchId === item.matchId)
    if (!game) continue
    if (entry.outcome === 'done') void checkGame(game)
    else if (entry.outcome === 'refused') gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'error', text: entry.detail } }
    else gameStates.value = { ...gameStates.value, [game.matchId]: { kind: 'queued', text: `Nouvel essai bientôt : ${entry.detail}` } }
  }
})

const customGames = computed(() =>
  (data.value?.customGames ?? []).map((game) => {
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

// --- Lifecycle -------------------------------------------------------------------------------------

let clock: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  clock = setInterval(() => { now.value = Date.now() }, 30_000)
  void load()
})

onBeforeUnmount(() => {
  if (clock) clearInterval(clock)
  checks.abort()
})

// Another account signed in on the client: what was shown belongs to the previous one.
watch(() => desktop.status.value?.summoner?.puuid, (puuid, previous) => {
  if (puuid && previous && puuid !== previous) void load()
})

const readAgo = computed(() => (readAt.value ? timeAgo(readAt.value, now.value) : null))
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="client-data-title">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h2 id="client-data-title" class="type-d3 m-0 text-ink">Ce que ton client sait</h2>
        <p class="type-small m-0 text-ink-3">
          Lu à la demande, jamais gardé par l'application.<template v-if="readAgo"> Lecture {{ readAgo }}.</template>
        </p>
      </div>
      <UiButton variant="secondary" size="sm" :busy="loading" :disabled="loading" @click="load">
        <Icon name="lucide:refresh-cw" class="size-3.5" aria-hidden="true" />
        Relire le client
      </UiButton>
    </div>

    <UiErrorState v-if="error" title="Lecture impossible" :description="error" retry-label="Réessayer" @retry="load" />

    <template v-else-if="data">
      <!-- Ranks -->
      <UiPanel heading-tag="h3" title="Classement" meta="lu dans le client">
        <div class="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          <div v-for="queue in ranks" :key="queue.key" class="flex items-center gap-3 rounded-3 border border-line px-3.5 py-3">
            <LolRankEmblem :rank="queue.rank" size="lg" icon-only />
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="type-label text-ink-3">{{ queue.name }}</span>
              <strong class="text-[0.875rem] font-[650]" :class="queue.rank.tier ? 'text-ink' : 'text-ink-3'">{{ queue.label }}</strong>
              <span class="type-mono text-ink-3">
                {{ queue.record }}<template v-if="queue.provisional"> · {{ queue.provisional }} de placement</template>
              </span>
            </div>
          </div>
          <p v-if="!ranks.length" class="type-small m-0 text-ink-3">Le client n'a pas donné de classement.</p>
        </div>
      </UiPanel>

      <!-- Skins -->
      <UiPanel heading-tag="h3" title="Skins possédés" :meta="`${skinCount} skins · ${data.championsOwned} champions`">
        <div class="flex flex-col gap-3 px-4 pb-4">
          <input
            v-model="skinQuery"
            type="search"
            aria-label="Chercher un skin ou un champion"
            placeholder="Chercher un skin ou un champion…"
            class="h-9 w-full max-w-[360px] rounded-2 border border-line bg-sunken px-3 text-[0.8125rem] text-ink placeholder:text-ink-3 focus:border-line-strong"
          >
          <ul v-if="visibleTiles.length" class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5 p-0">
            <li v-for="tile in visibleTiles" :key="tile.id" class="flex min-w-0 flex-col gap-1">
              <img
                v-if="!brokenArt.has(tile.id)"
                :src="tile.art"
                :alt="tile.name"
                loading="lazy"
                class="aspect-[308/560] w-full rounded-2 bg-sunken object-cover"
                @error="markBroken(tile.id)"
              >
              <span v-else class="flex aspect-[308/560] w-full items-center justify-center rounded-2 bg-sunken px-2 text-center text-[11px] text-ink-3">
                {{ tile.champion }}
              </span>
              <span class="line-clamp-2 text-[11.5px] leading-tight font-semibold text-ink" :title="tile.name">{{ tile.name }}</span>
            </li>
          </ul>
          <p v-else class="type-small m-0 text-ink-3">
            {{ skinCount ? 'Aucun skin ne correspond.' : 'Aucun skin lu : le client charge peut-être encore sa collection.' }}
          </p>
          <UiButton
            v-if="!showAllSkins && !skinQuery.trim() && skinTiles.length > SKINS_PREVIEW"
            variant="quiet"
            size="sm"
            class="self-start"
            @click="showAllSkins = true"
          >
            Afficher les {{ skinTiles.length }} skins
          </UiButton>
        </div>
      </UiPanel>

      <!-- Custom games -->
      <UiPanel heading-tag="h3" title="Parties personnalisées" :meta="`${data.historyDepth} dernières parties du client`">
        <div class="flex flex-col gap-2 px-4 pb-4">
          <p class="type-small m-0 text-ink-3">
            Riot ne publie les parties personnalisées nulle part : seul le client les a. Celles d'une 5v5 du
            crew s'importent dans JungleDiff, timeline comprise.
          </p>
          <ul v-if="customGames.length" class="m-0 grid list-none gap-2 p-0">
            <li
              v-for="row in customGames"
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

    <div v-else class="grid gap-4" aria-hidden="true">
      <UiSkeleton class="h-28 w-full rounded-5" />
      <UiSkeleton class="h-64 w-full rounded-5" />
    </div>
  </section>
</template>
