<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import LolGameTabs from '~/components/lol/game/LolGameTabs.vue'
import type { GameTab } from '~/components/lol/game/LolGameTabs.vue'
import DesktopHero from '~/components/desktop/DesktopHero.vue'
import DesktopNowPanel from '~/components/desktop/DesktopNowPanel.vue'
import DesktopCrewOnline from '~/components/desktop/DesktopCrewOnline.vue'
import DesktopTonight from '~/components/desktop/DesktopTonight.vue'
import DesktopNuzlolCard from '~/components/desktop/DesktopNuzlolCard.vue'
import { useDdragonChampions } from '~/composables/useDdragonChampions'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useDesktopClientRead } from '~/composables/useDesktopClientRead'
import { useGameOnLol } from '~/composables/useGameOnLol'
import type { LeaguePlayer, LoLMasteryDto, LoLNuzlolRunCardDto } from '~/lib/types'
import { isAbortError } from '~/lib/types/error'
import { useAuthStore } from '~/stores/auth'
import { useLolStore } from '~/stores/lol'
import { timeAgo } from '~/utils/date'
import { crewByRiotId, riotIdKey } from '~/utils/desktop-crew'
import { lpStakes } from '~/utils/lol-lp-stakes'
import type { LpStakes } from '~/utils/lol-lp-stakes'

const DesktopDownload = defineAsyncComponent(() => import('~/components/desktop/DesktopDownload.vue'))
const DesktopAccountTab = defineAsyncComponent(() => import('~/components/desktop/DesktopAccountTab.vue'))
const DesktopCollectionTab = defineAsyncComponent(() => import('~/components/desktop/DesktopCollectionTab.vue'))
const DesktopHistoryTab = defineAsyncComponent(() => import('~/components/desktop/DesktopHistoryTab.vue'))
const DesktopAppTab = defineAsyncComponent(() => import('~/components/desktop/DesktopAppTab.vue'))

/**
 * `/desktop`. In a browser, the app's download page. In the app: who is signed in to the League client, what
 * it is doing now (lobby, queue, champion select, game, its end), the account as the client and JungleDiff know
 * it, and the app's own workings. Everything depends on the window: nothing renders on the server.
 */

const desktop = useDesktopClient()
const authStore = useAuthStore()
const lolStore = useLolStore()
const api = useGameOnLol()
const champions = useDdragonChampions()
const clientRead = useDesktopClientRead()

useSeoMeta({
  title: 'Application de bureau',
  description: 'L\'application JungleDiff pour macOS et Windows : ton salon, ta sélection et ta partie en direct, tes LP exacts et tes saisons, lus dans le client League of Legends.',
})

const mounted = ref(false)
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | null = null
const extras = new AbortController()

onMounted(() => {
  mounted.value = true
  clock = setInterval(() => { now.value = Date.now() }, 1000)
  if (desktop.inApp) void lolStore.fetchPlayers(extras.signal).catch(() => null)
})

onBeforeUnmount(() => {
  if (clock) clearInterval(clock)
  extras.abort()
})

const status = computed(() => desktop.status.value)
const client = computed(() => clientRead.data.value)

// --- The crew and the JungleDiff account behind the client's ------------------------------------------

const crew = computed(() => crewByRiotId(lolStore.players))

/** Matched by Riot ID: the client's PUUID is not the one JungleDiff stores. */
const player = computed<LeaguePlayer | null>(() => {
  const key = riotIdKey(status.value?.summoner?.riotId ?? client.value?.account?.riotId)
  if (!key) return null
  return lolStore.players.find(candidate =>
    riotIdKey(`${candidate.riotGamesNickname ?? ''}#${candidate.riotGamesTagLine ?? ''}`) === key) ?? null
})

// What JungleDiff keeps of that account: mastery, the LP of the latest games, the NuzLoL runs. Read once per
// account; a failure leaves its block on its empty state.
const mastery = shallowRef<LoLMasteryDto | null>(null)
const stakes = shallowRef<LpStakes | null>(null)
const runs = shallowRef<LoLNuzlolRunCardDto[] | null>(null)

async function quietly<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch (failure) {
    if (!isAbortError(failure)) console.error('[desktop] account read failed', failure)
    return null
  }
}

watch(() => player.value?.id ?? null, async (id) => {
  mastery.value = null
  stakes.value = null
  runs.value = null
  if (id == null) return
  const signal = extras.signal
  const [readMastery, changes, readRuns] = await Promise.all([
    quietly(() => api.getSummonerMastery(id, 200, signal)),
    quietly(() => api.getRankChanges(id, 'Solo', 40, undefined, signal)),
    quietly(() => api.getNuzlolPlayerRuns(id, signal)),
  ])
  if (player.value?.id !== id) return
  mastery.value = readMastery
  stakes.value = changes ? lpStakes(changes) : null
  runs.value = readRuns ?? null
})

// --- Tabs ---------------------------------------------------------------------------------------------

type DesktopTab = 'account' | 'collection' | 'history' | 'app'
const activeTab = ref<DesktopTab>('account')
const asDesktopTab = (id: string): DesktopTab =>
  (['account', 'collection', 'history', 'app'] as const).find(tab => tab === id) ?? 'account'

const tabs = computed<GameTab[]>(() => {
  const skins = client.value?.skins.reduce((sum, champion) => sum + champion.skins.length, 0) ?? null
  const pending = desktop.pending.value.length
  return [
    { id: 'account', label: 'Compte', icon: 'lucide:user-round' },
    { id: 'collection', label: 'Collection', icon: 'lucide:shirt', badge: skins ? `${skins}` : null },
    { id: 'history', label: 'Historique', icon: 'lucide:history' },
    { id: 'app', label: 'Application', icon: 'lucide:app-window', badge: pending ? `${pending} en attente` : null },
  ]
})

// --- Update -------------------------------------------------------------------------------------------

// A release the app downloaded in the background: installed on demand here, or when the app quits.
const update = computed(() => desktop.update.value)
const installing = ref(false)
const installError = ref<string | null>(null)
const installNow = async () => {
  installing.value = true
  installError.value = null
  try {
    // On success the app restarts: nothing after this line runs.
    await desktop.installUpdate()
  } catch (failure) {
    installError.value = typeof failure === 'string' ? failure : 'La mise à jour n\'a pas pu s\'installer.'
  } finally {
    installing.value = false
  }
}

const readAgo = computed(() => (clientRead.readAt.value ? timeAgo(clientRead.readAt.value, now.value) : null))
</script>

<template>
  <div class="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 py-8 md:px-6 md:py-10">
    <header v-if="!mounted || !desktop.inApp" class="flex flex-col gap-2">
      <p class="type-label m-0 text-ink-3">Application de bureau · macOS et Windows</p>
      <h1 class="type-d2 m-0 text-ink">L'application JungleDiff</h1>
      <p class="type-body m-0 max-w-[60ch] text-ink-2">
        Elle lit ton client League of Legends — salon, sélection, partie en cours, LP exacts, saisons,
        collection, parties personnalisées — et l'envoie à JungleDiff avec ta session. Elle ne modifie
        jamais le client.
      </p>
      <NuxtLink to="/changelog?app=desktop" class="type-small inline-flex w-fit items-center gap-1 font-semibold text-canopy no-underline hover:underline hover:underline-offset-[3px]">
        Nouveautés de l'application
        <Icon name="lucide:arrow-right" class="size-3.5 shrink-0" aria-hidden="true" />
      </NuxtLink>
    </header>
    <h1 v-else class="sr-only">Client LoL</h1>

    <template v-if="mounted">
      <!-- A plain browser: no native side to report on, so this is where the app is downloaded. -->
      <DesktopDownload v-if="!desktop.inApp" class="max-w-[880px]" />

      <!-- In the app, before its first status, or at a contract this page does not speak. -->
      <UiPanel v-else-if="!desktop.isDesktop.value" heading-tag="h2" title="Application à mettre à jour">
        <p class="type-body m-0 px-4 pb-4 text-ink-2">
          <template v-if="desktop.status.value">
            Cette version de l'application ne parle plus le même langage que le site. Elle se met à jour
            toute seule à sa prochaine fermeture ; sinon, télécharge la dernière version.
          </template>
          <template v-else>Connexion à l'application…</template>
        </p>
      </UiPanel>

      <template v-else-if="status">
        <div v-if="update" class="flex flex-col gap-3 rounded-3 border border-line bg-canopy-soft px-4 py-3.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="m-0 flex min-w-0 flex-col gap-0.5">
              <strong class="type-title text-ink">Version {{ update.version }} prête</strong>
              <span class="type-small text-ink-2">
                Téléchargée et vérifiée. Redémarre l'application pour l'installer, sinon elle s'installera
                quand tu la fermeras.
              </span>
            </p>
            <UiButton variant="primary" :busy="installing" @click="installNow">
              <Icon name="lucide:rotate-ccw" class="size-4" aria-hidden="true" />
              Redémarrer et mettre à jour
            </UiButton>
          </div>
          <p v-if="update.notes" class="type-small m-0 whitespace-pre-line text-ink-2">{{ update.notes }}</p>
          <p v-if="installError" class="type-small m-0 text-loss-ink" role="alert">{{ installError }}</p>
        </div>

        <DesktopHero :status="status" :client="client" :player="player" />

        <div
          v-if="!authStore.isAuthenticated"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3 border border-line bg-canopy-soft px-4 py-3.5"
        >
          <p class="type-small m-0 text-ink">
            Connecte-toi : sans session, ce que l'application lit reste en attente (6 h au plus).
          </p>
          <UiButton variant="gold" @click="authStore.login()">Se connecter</UiButton>
        </div>

        <div class="grid items-start gap-6 rail:grid-cols-[minmax(0,1fr)_320px]">
          <div class="flex min-w-0 flex-col gap-4">
            <DesktopNowPanel
              :status="status"
              :table="champions"
              :crew="crew"
              :mastery="mastery"
              :player-id="player?.id ?? null"
            />

            <LolGameTabs
              :tabs="tabs"
              :active-id="activeTab"
              label="Sections du client"
              @update:active-id="activeTab = asDesktopTab($event)"
            />

            <div class="@container flex flex-col gap-4">
              <DesktopAppTab v-if="activeTab === 'app'" :status="status" :now="now" />
              <template v-else-if="status.client !== 'connected'">
                <UiEmptyState
                  title="Client LoL fermé"
                  description="Ton compte, ta collection et ton historique se lisent dans le client : lance League of Legends."
                />
              </template>
              <UiErrorState
                v-else-if="clientRead.error.value"
                title="Lecture impossible"
                :description="clientRead.error.value"
                retry-label="Réessayer"
                @retry="clientRead.load"
              />
              <template v-else-if="client">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <p class="type-small m-0 text-ink-3">
                    Lu dans le client à la demande, jamais gardé par l'application.<template v-if="readAgo"> Lecture {{ readAgo }}.</template>
                  </p>
                  <UiButton variant="quiet" size="sm" :busy="clientRead.loading.value" @click="clientRead.load">
                    <Icon name="lucide:refresh-cw" class="size-3.5" aria-hidden="true" />
                    Relire le client
                  </UiButton>
                </div>
                <DesktopAccountTab v-if="activeTab === 'account'" :client="client" :player="player" :mastery="mastery" :table="champions" />
                <DesktopCollectionTab v-else-if="activeTab === 'collection'" :client="client" :table="champions" />
                <DesktopHistoryTab
                  v-else
                  :client="client"
                  :table="champions"
                  :player-id="player?.id ?? null"
                  :history-synced-at="status.historySyncedAt ?? null"
                  :now="now"
                />
              </template>
              <div v-else class="grid gap-4" aria-hidden="true">
                <UiSkeleton class="h-28 w-full rounded-5" />
                <UiSkeleton class="h-64 w-full rounded-5" />
              </div>
            </div>
          </div>

          <aside class="flex flex-col gap-4 rail:sticky rail:top-20" aria-label="À côté">
            <DesktopCrewOnline :friends="status.friends" :crew="crew" :table="champions" :now="now" />
            <DesktopTonight :games="client?.games" :stakes="stakes" :now="now" />
            <DesktopNuzlolCard :runs="player ? runs : null" />
          </aside>
        </div>
      </template>
    </template>

    <div v-else class="grid gap-4" aria-hidden="true">
      <UiSkeleton class="h-36 w-full rounded-5" />
      <UiSkeleton class="h-28 w-full rounded-5" />
    </div>
  </div>
</template>
