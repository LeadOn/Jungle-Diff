<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from '#app'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useNuzlolLive } from '~/composables/useNuzlolLive'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useAuthStore } from '~/stores/auth'
import { useNuzlolStore } from '~/stores/nuzlol'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { timeAgo } from '~/utils/date'
import { NUZLOL_MODE_LABELS, NUZLOL_STATUS_LABELS, nuzlolChampion, nuzlolPlainText } from '~/utils/lol-nuzlol'
import { NUZLOL_TIER_COLOR, nuzlolLpUnit, nuzlolRankLabel, nuzlolTier } from '~/utils/lol-nuzlol-scene'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolActionResultDto, LoLNuzlolRules, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolAdventure from '~/components/nuzlol/NuzlolAdventure.vue'
import NuzlolDesktopCallout from '~/components/nuzlol/NuzlolDesktopCallout.vue'
import NuzlolLiveBand from '~/components/nuzlol/NuzlolLiveBand.vue'
import NuzlolTeam from '~/components/nuzlol/NuzlolTeam.vue'
import NuzlolToasts from '~/components/nuzlol/NuzlolToasts.vue'
import NuzlolUnlock from '~/components/nuzlol/NuzlolUnlock.vue'

// The page opens on the adventure: the other tabs, the champion sheet and the starter reveal load when first shown.
const NuzlolChampionSheet = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolChampionSheet.vue'))
const NuzlolInGame = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolInGame.vue'))
const NuzlolJournal = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolJournal.vue'))
const NuzlolMemorial = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolMemorial.vue'))
const NuzlolRulesForm = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolRulesForm.vue'))
const NuzlolShop = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolShop.vue'))
const NuzlolStarterReveal = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolStarterReveal.vue'))
const NuzlolWheel = defineAsyncComponent(() => import('~/components/nuzlol/NuzlolWheel.vue'))

/**
 * A run. Read after mount, since what the viewer may do (`canEdit`) depends on the session. New
 * games arrive through the API's background job (every few minutes) or a manual sync. Inside the
 * JungleDiff desktop app they also arrive as soon as the League client says a game ended (relayed by
 * `useDesktopClient`), and the owner sees the game in progress (`NuzlolLiveBand`), and in « En game » what the
 * champion played may take (picked on its own while the app reads a game that counts).
 */
const route = useRoute()
const api = useGameOnLol()
const store = useNuzlolStore()
const voice = useNuzlolVoice()
const auth = useAuthStore()
const desktop = useDesktopClient()
const { status: liveStatus } = useNuzlolLive()

const runId = computed(() => Number(route.params.id))
// Shallow: a run is a large document, always replaced whole (a re-read, an action's answer), never changed in place.
const dto = shallowRef<LoLNuzlolRunDto | null>(null)
const loading = ref(true)
const notFound = ref(false)
const loadError = ref<string | null>(null)
const busy = ref(false)
const syncing = ref(false)
const openUid = ref<string | null>(null)
const now = ref(0)

type Tab = 'adventure' | 'ingame' | 'team' | 'wheel' | 'memorial' | 'shop' | 'journal' | 'rules'
const tab = ref<Tab>('adventure')

const requests = new AbortController()
let poll: ReturnType<typeof setInterval> | null = null
let clock: ReturnType<typeof setInterval> | null = null
/**
 * Raised when an action or a sync starts and when its answer lands. A quiet re-read that saw it move while it waited
 * read the run before that change: its answer is dropped, or it would put back the state the action just replaced.
 */
let changes = 0

const run = computed(() => dto.value?.run ?? null)
const live = computed(() => run.value?.status === 'active' || run.value?.status === 'paused')
// Rules are an admin setting: the API refuses the action to anyone else.
const rulesEditable = computed(() => !!dto.value?.canEdit && live.value && auth.isAdmin)

const load = async (quiet = false) => {
  if (!quiet) loading.value = true
  loadError.value = null
  const at = changes
  try {
    const answer = await api.getNuzlolRun(runId.value, requests.signal)
    if (quiet && (changes !== at || busy.value || syncing.value)) return
    if (!answer?.run) {
      notFound.value = true
      return
    }
    dto.value = answer
  } catch (error) {
    if (isAbortError(error)) return
    if (errorStatusCode(error) === 404) {
      notFound.value = true
      return
    }
    if (!quiet) {
      console.error('[nuzlol] Run indisponible:', error)
      loadError.value = 'La run n’a pas pu être lue.'
    }
  } finally {
    loading.value = false
  }
}

const apply = (result: LoLNuzlolActionResultDto, quietToasts = false) => {
  changes++
  const before = dto.value
  // An answer built without the owner's context (an undo) says nothing of their collection: keep what was known.
  dto.value = result.run.ownedChampions === null && before?.ownedChampions
    ? { ...result.run, ownedChampions: before.ownedChampions, ownedSkins: Object.keys(result.run.ownedSkins ?? {}).length ? result.run.ownedSkins : before.ownedSkins }
    : result.run
  if (result.toasts.length && !quietToasts) store.push(result.toasts)
}

const refuse = (error: unknown, fallback: string) => {
  if (isAbortError(error)) return
  const status = errorStatusCode(error)
  const text = status >= 400 && status < 500 && error instanceof Error ? error.message : fallback
  store.push([{ kind: 'warn', title: 'Action refusée', text, icon: null }])
}

const act = async (action: LoLNuzlolAction, request: LoLNuzlolActionRequest = {}) => {
  if (busy.value) return
  busy.value = true
  changes++
  try {
    // A laid egg reveals its parents in its own dialog, after the strip: its toast would give them away.
    const egg = action === 'buy' && !!request.item?.startsWith('egg_')
    apply(await api.actOnNuzlolRun(runId.value, action, request, requests.signal), egg)
  } catch (error) {
    refuse(error, 'L’API n’a pas répondu. Réessaie dans un instant.')
  } finally {
    busy.value = false
  }
}

const sync = async (refresh: boolean) => {
  // Not during an action: the later answer wins, and it may be the sync's, read before the action landed.
  if (syncing.value || busy.value) return
  syncing.value = true
  changes++
  try {
    apply(await api.syncNuzlolRun(runId.value, refresh, requests.signal))
  } catch (error) {
    refuse(error, 'La synchronisation a échoué.')
  } finally {
    syncing.value = false
  }
}

onMounted(async () => {
  document.addEventListener('pointerdown', closeMenu)
  document.addEventListener('keydown', closeMenu)
  now.value = Date.now()
  clock = setInterval(() => { now.value = Date.now() }, 30000)
  // The background job applies games every few minutes; a quiet re-read keeps an open page current.
  poll = setInterval(() => {
    if (!document.hidden && !busy.value && !syncing.value && dto.value) void load(true)
  }, 60000)
  void store.fetchMeta(requests.signal).catch((error) => {
    if (!isAbortError(error)) console.error('[nuzlol] Données du patch indisponibles:', error)
  })
  await load()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeMenu)
  document.removeEventListener('keydown', closeMenu)
  if (poll) clearInterval(poll)
  if (clock) clearInterval(clock)
  requests.abort()
})

watch(runId, () => {
  dto.value = null
  notFound.value = false
  void load()
})

const rankLabel = computed(() => (run.value ? nuzlolRankLabel(run.value.rank, { unit: nuzlolLpUnit(run.value) }) : ''))
const rankColor = computed(() => {
  const tier = nuzlolTier(run.value?.rank?.tier)
  return tier ? NUZLOL_TIER_COLOR[tier] : null
})

// The run pill's menu closes on a click elsewhere or on Escape.
const menuOpen = ref(false)
const pill = ref<HTMLElement | null>(null)
const closeMenu = (event: Event) => {
  if (!menuOpen.value) return
  if (event instanceof KeyboardEvent ? event.key === 'Escape' : !pill.value?.contains(event.target as Node)) menuOpen.value = false
}
const openChampion = computed(() => (run.value ? nuzlolChampion(run.value, openUid.value) : undefined))
const ownedKeys = computed(() => run.value?.champions.map(c => c.key) ?? [])
const rerolls = computed(() => run.value?.inventory.reroll ?? 0)
const openWheels = computed(() => run.value?.wheels.filter(w => w.status === 'ready' || w.status === 'spun') ?? [])
const closedWheels = computed(() => (run.value?.wheels.filter(w => w.status === 'done' || w.status === 'released') ?? []).slice().reverse())
const syncedAgo = computed(() => (dto.value?.lastSyncOn && now.value ? timeAgo(dto.value.lastSyncOn, now.value) : null))
const wheelChampionName = (uid: string | null) => (run.value && uid ? nuzlolChampion(run.value, uid)?.name ?? '' : '')

/**
 * The team champion of the game in progress, when the desktop app reads one that counts. Uids are run-local, so the
 * champion must match too: on the owner's run of another queue, the same uid names someone else.
 */
const liveUid = computed(() => {
  const build = liveStatus.value?.build
  if (!build || !run.value) return null
  return nuzlolChampion(run.value, build.uid)?.championId === build.championId ? build.uid : null
})

const fallenCount = computed(() => run.value?.champions.filter(c => c.status !== 'alive').length ?? 0)

/** The tab bar, drawn like the standalone app's header tabs; an open wheel gets a pulsing dot. */
interface RunTab { value: Tab, label: string, count?: number, alert?: boolean }
const TABS = computed<RunTab[]>(() => [
  { value: 'adventure', label: 'Aventure' },
  // What the champion played may take: for the owner of a run in progress only.
  ...(dto.value?.canEdit && live.value ? [{ value: 'ingame' as const, label: 'En game' }] : []),
  { value: 'team', label: 'Équipe' },
  { value: 'wheel', label: 'Roue', count: openWheels.value.length || undefined, alert: openWheels.value.length > 0 },
  { value: 'memorial', label: 'Mémorial', count: fallenCount.value || undefined },
  { value: 'shop', label: 'Boutique' },
  { value: 'journal', label: 'Journal' },
  // Rules are an admin setting: nobody else even sees them.
  ...(auth.isAdmin ? [{ value: 'rules' as const, label: 'Règles' }] : []),
])

// A tab that goes away (the run ends or is set aside: no more « En game ») gives way to the adventure.
watch(TABS, (tabs) => {
  if (!tabs.some(t => t.value === tab.value)) tab.value = 'adventure'
})

const setTab = (value: string) => {
  if (TABS.value.some(t => t.value === value)) tab.value = value as Tab
}

/** A step clicked on the mountain: the journal, opened on that game. */
const focusGame = ref<number | null>(null)
const showGame = (no: number) => {
  focusGame.value = no
  tab.value = 'journal'
}
watch(tab, (value) => {
  if (value !== 'journal') focusGame.value = null
})

// `?game=N` (the match page's « Voir la run »): the journal, opened on that game, once the run is read.
const askedGame = Number(route.query.game)
if (Number.isInteger(askedGame) && askedGame > 0) {
  const stop = watch(run, (value) => {
    if (!value) return
    stop()
    if (value.status !== 'starter' && value.games.some(g => g.no === askedGame)) showGame(askedGame)
  })
}

// The rules tab edits a copy; the run's own rules only change once the API accepts them. Every re-read brings a new
// `rules` object: the copy is reset only when the rules themselves changed, or an admin's edit would vanish each minute.
const draftRules = ref<LoLNuzlolRules | null>(null)
const savedRules = computed(() => (run.value ? JSON.stringify(run.value.rules) : null))
watch(savedRules, () => {
  const rules = run.value?.rules
  draftRules.value = rules ? { ...rules, prices: { ...rules.prices } } : null
}, { immediate: true })
const rulesChanged = computed(() => !!draftRules.value && savedRules.value !== null && JSON.stringify(draftRules.value) !== savedRules.value)

const abandon = () => {
  if (window.confirm('Abandonner la run ? Elle rejoint le mémorial et ne pourra plus avancer.')) void act('abandon')
}

// As on /nuzlol: one run is played per queue, so taking this one back sets the current one aside.
const resume = () => {
  const mode = run.value ? NUZLOL_MODE_LABELS[run.value.mode] : ''
  if (window.confirm(`Reprendre cette run met de côté ta run ${mode} en cours, s’il y en a une : tu pourras la reprendre. Continuer ?`)) void act('activate')
}

const VOICE_LABELS = { voices: 'Son activé', muted: 'Son coupé' } as const

useSeoMeta({
  title: () => (dto.value ? `NuzLoL · ${dto.value.player.nickname} · run #${dto.value.run.number}` : 'NuzLoL'),
  description: 'Une run NuzLoL du crew : équipe, captures, morts et montée au classement.',
})
</script>

<template>
  <div class="nz-skin nz-stage -mt-7 -mb-12 mx-[calc(50%-50vw)] flex min-h-[80vh] flex-col md:-mt-9 md:-mb-14">
    <!-- The NuzLoL stage runs edge to edge, between the site header and the footer. -->
    <NuzlolToasts />
    <NuzlolUnlock :run="dto?.run ?? null" :editable="!!dto?.canEdit" @name="(uid, nickname) => act('rename', { uid, nickname })" />

    <div v-if="loading" class="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 py-8 md:px-6 rail:px-8" aria-busy="true">
      <UiSkeleton class="h-56 w-full rounded-2" />
      <UiSkeleton class="h-10 w-80" />
      <UiSkeleton class="h-72 w-full rounded-2" />
    </div>

    <div v-else-if="notFound" class="mx-auto flex w-full max-w-[720px] flex-col items-start gap-3 px-4 py-16">
      <p class="nz-kicker m-0 text-nz-red">NuzLoL</p>
      <h1 class="nz-title m-0">Run introuvable</h1>
      <p class="m-0 text-nz-muted">Elle n’existe pas, ou plus.</p>
      <NuxtLink to="/nuzlol" class="nz-btn-ghost mt-2">Retour à NuzLoL</NuxtLink>
    </div>

    <div v-else-if="loadError || !dto || !run" class="mx-auto w-full max-w-[720px] px-4 py-12">
      <UiErrorState title="Run indisponible" :description="loadError ?? undefined" retry-label="Réessayer" @retry="load()" />
    </div>

    <template v-else>
      <!-- The game bar, as the standalone app's header: who and which run, the tabs, and the run's controls. -->
      <header class="sticky top-[57px] z-40 border-b border-nz-line bg-nz-deep/92 backdrop-blur-md">
        <div class="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-0 px-4 md:px-6 xl:gap-x-4">
          <div class="flex h-14 min-w-0 items-center gap-3">
            <NuxtLink to="/nuzlol" class="nz-cond flex shrink-0 items-center gap-1.5 text-[19px] tracking-[0.06em] text-nz-text no-underline uppercase hover:text-nz-gold-2" aria-label="NuzLoL, toutes les runs">
              <Icon name="lucide:star" class="size-4 fill-nz-red text-nz-red" aria-hidden="true" />
              Nuz<span class="text-nz-red">LoL</span>
            </NuxtLink>
            <span class="h-6 w-px bg-nz-line-2" aria-hidden="true" />
            <div ref="pill" class="relative">
              <button
                type="button"
                class="nz-label flex h-9 cursor-pointer items-center gap-2 rounded-1 border border-nz-line-2 bg-nz-panel px-2.5 text-[13px] text-nz-text transition-colors duration-150 ease-out hover:border-nz-gold"
                :aria-expanded="menuOpen"
                aria-haspopup="menu"
                @click="menuOpen = !menuOpen"
              >
                <span v-if="run.status === 'active'" class="nz-ping nz-ping-red size-[7px]" aria-hidden="true" />
                <span class="max-w-[16ch] truncate text-nz-text-2 max-sm:hidden lg:max-2xl:hidden">{{ dto.player.nickname }}</span>
                <b>Run #{{ run.number }}</b>
                <span class="rounded-[3px] bg-nz-gold/15 px-1.5 py-px text-[10.5px] text-nz-gold">{{ NUZLOL_MODE_LABELS[run.mode] }}</span>
                <span
                  v-if="dto.outdated"
                  class="rounded-[3px] border border-nz-line-2 px-1.5 py-px text-[10px] text-nz-muted max-2xl:hidden"
                  title="Créée sous des règles plus anciennes : elle continue avec les siennes."
                >Ancienne version</span>
                <Icon name="lucide:chevron-down" class="size-3.5 text-nz-muted transition-transform duration-150" :class="menuOpen ? 'rotate-180' : ''" aria-hidden="true" />
              </button>
              <div
                v-if="menuOpen"
                role="menu"
                class="absolute top-[calc(100%+6px)] left-0 z-10 grid min-w-[250px] gap-0.5 rounded-2 border border-nz-line-2 bg-nz-panel p-1.5 shadow-[0_18px_40px_-12px] shadow-nz-deep"
                @click="menuOpen = false"
              >
                <p class="nz-label m-0 px-2.5 pt-1.5 pb-1 text-[11px] text-nz-muted">
                  {{ NUZLOL_STATUS_LABELS[run.status] }} · {{ dto.summary.survived }} game{{ dto.summary.survived > 1 ? 's' : '' }} survécue{{ dto.summary.survived > 1 ? 's' : '' }}
                </p>
                <p v-if="dto.outdated" class="m-0 px-2.5 pb-1.5 text-[11.5px] text-nz-muted">
                  Ancienne version : créée sous des règles plus anciennes, elle garde les siennes.
                </p>
                <NuxtLink to="/nuzlol" role="menuitem" class="nz-menu-item">
                  <Icon name="lucide:arrow-left" class="size-3.5" aria-hidden="true" />Toutes les runs
                </NuxtLink>
                <button v-if="dto.canEdit && dto.canUndo" type="button" role="menuitem" class="nz-menu-item" :disabled="busy" @click="act('undo')">
                  <Icon name="lucide:undo-2" class="size-3.5" aria-hidden="true" />Annuler la dernière étape
                </button>
                <button v-if="dto.canEdit && (live || run.status === 'starter')" type="button" role="menuitem" class="nz-menu-item" :disabled="busy" @click="act('park')">
                  <Icon name="lucide:archive" class="size-3.5" aria-hidden="true" />Mettre de côté
                </button>
                <button v-if="dto.canEdit && run.status === 'parked'" type="button" role="menuitem" class="nz-menu-item" :disabled="busy" @click="resume">
                  <Icon name="lucide:play" class="size-3.5" aria-hidden="true" />Reprendre la run
                </button>
                <button v-if="dto.canEdit && (live || run.status === 'starter' || run.status === 'parked')" type="button" role="menuitem" class="nz-menu-item !text-nz-red-ink" :disabled="busy" @click="abandon">
                  <Icon name="lucide:flag" class="size-3.5" aria-hidden="true" />Abandonner la run
                </button>
              </div>
            </div>
          </div>

          <!--
            Below lg: the tabs take a row of their own and scroll. From lg: they sit between the run pill and
            the controls, centred only while they fit (`justify-center-safe`): a centred row too wide for its
            box would push its first tabs out of reach, under the run pill. Up to 2xl the bar is compact (tighter
            tabs; the player's name and the run's rank wait for 2xl, the client is a dot that the site header
            names) so that the eight tabs of an admin playing their own run fit beside the controls.
          -->
          <nav v-if="run.status !== 'starter'" aria-label="Sections de la run" class="order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto border-t border-nz-line px-2 [scrollbar-width:none] lg:order-none lg:mx-0 lg:w-auto lg:min-w-0 lg:flex-1 lg:border-t-0 lg:px-0">
            <ul class="m-0 flex h-12 list-none gap-0.5 p-0 lg:h-14 lg:justify-center-safe">
              <li v-for="t in TABS" :key="t.value" class="h-full">
                <button
                  type="button"
                  class="nz-cond relative flex h-full cursor-pointer items-center gap-1.5 border-0 bg-transparent px-3 text-[15px] tracking-[0.1em] whitespace-nowrap uppercase transition-colors duration-150 ease-out lg:max-2xl:px-1.5 lg:max-2xl:tracking-[0.05em]"
                  :class="tab === t.value ? 'text-nz-text' : 'text-nz-muted hover:text-nz-text'"
                  :aria-current="tab === t.value ? 'page' : undefined"
                  @click="setTab(t.value)"
                >
                  {{ t.label }}
                  <span v-if="t.count" class="nz-num rounded-full px-1.5 py-px text-[11px]" :class="t.alert ? 'bg-nz-red text-nz-white' : 'bg-nz-panel-2 text-nz-text-2'">{{ t.count }}</span>
                  <span v-if="tab === t.value" class="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-nz-red shadow-[0_0_14px_var(--nz-red)]" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </nav>
          <span v-else class="flex-1" aria-hidden="true" />

          <div class="ml-auto flex items-center gap-2 lg:ml-0">
            <template v-if="dto.canEdit">
              <button v-if="run.status === 'active'" type="button" class="nz-bar-btn" :disabled="busy" aria-label="Mettre la run en pause" title="Pause" @click="act('pause')">
                <Icon name="lucide:pause" class="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="nz-bar-btn"
                :class="voice.mode.value === 'voices' ? 'text-nz-gold' : 'text-nz-muted'"
                :aria-pressed="voice.mode.value === 'voices'"
                :aria-label="VOICE_LABELS[voice.mode.value]"
                :title="VOICE_LABELS[voice.mode.value]"
                @click="voice.setMode(voice.mode.value === 'voices' ? 'muted' : 'voices')"
              >
                <Icon :name="voice.mode.value === 'voices' ? 'lucide:volume-2' : 'lucide:volume-x'" class="size-4" aria-hidden="true" />
              </button>
            </template>
            <button
              v-if="live && dto.canEdit"
              type="button"
              class="nz-label flex h-9 cursor-pointer items-center gap-2 rounded-full border border-nz-green/45 bg-nz-green/8 px-3 text-[11.5px] text-nz-green transition-colors duration-150 ease-out hover:bg-nz-green/15 disabled:cursor-wait"
              :disabled="syncing || busy"
              :aria-busy="syncing || undefined"
              :title="dto.syncMessage ? nuzlolPlainText(dto.syncMessage) ?? undefined : 'Relire les games depuis Riot'"
              @click="sync(true)"
            >
              <Icon name="lucide:refresh-cw" class="size-3.5" :class="syncing ? 'animate-spin' : ''" aria-hidden="true" />
              <span class="max-sm:hidden lg:max-xl:hidden">{{ syncing ? 'Mise à jour…' : syncedAgo ? `Synchro · ${syncedAgo}` : 'Synchroniser' }}</span>
            </button>
            <span v-else-if="syncedAgo" class="nz-label text-[11.5px] text-nz-muted max-sm:hidden lg:max-xl:hidden">Synchro · {{ syncedAgo }}</span>
            <span
              v-if="dto.canEdit && desktop.isDesktop.value"
              class="nz-label flex items-center gap-1.5 text-[11.5px] max-sm:hidden"
              :class="desktop.clientConnected.value ? 'text-nz-text-2' : 'text-nz-muted'"
              :title="desktop.clientConnected.value ? 'L’appli JungleDiff lit ton client LoL' : 'Lance le client LoL pour que l’appli le lise'"
            >
              <span class="size-2 rounded-full" :class="desktop.clientConnected.value ? 'bg-nz-green' : 'bg-nz-faint'" aria-hidden="true" />
              <span class="sr-only">{{ desktop.clientConnected.value ? 'Client LoL' : 'Client fermé' }}</span>
            </span>
            <span class="hidden flex-col items-end leading-[1.1] 2xl:flex">
              <b class="nz-cond text-[17px] tracking-[0.03em]" :style="rankColor ? { color: rankColor } : undefined">{{ rankLabel }}</b>
              <small class="nz-label text-[10.5px] text-nz-muted">{{ dto.summary.avgElo ? `moy. ${dto.summary.avgElo}` : 'Rang de la run' }}</small>
            </span>
          </div>
        </div>
      </header>

      <div
        v-if="run.status === 'paused'"
        class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-nz-gold/35 bg-gradient-to-r from-nz-gold/5 via-nz-gold/14 to-nz-gold/5 px-4 py-2.5 text-center"
        role="status"
      >
        <span class="nz-cond text-[16px] tracking-[0.1em] text-nz-gold-2 uppercase">Run en pause</span>
        <span class="text-[13px] text-nz-text-2">Les games jouées pendant la pause ne comptent pas.</span>
        <button v-if="dto.canEdit" type="button" class="nz-btn nz-btn-sm animate-[nz-pulse_1.8s_ease-in-out_infinite]" :disabled="busy" @click="act('resume')">
          <Icon name="lucide:play" class="size-3.5" aria-hidden="true" />Reprendre la run
        </button>
      </div>

      <div
        v-if="run.status === 'parked'"
        class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-nz-line-2 bg-nz-panel px-4 py-2.5 text-center"
        role="status"
      >
        <span class="nz-cond text-[16px] tracking-[0.1em] text-nz-text uppercase">Run mise de côté</span>
        <span class="text-[13px] text-nz-text-2">Elle ne prend aucune game. Reprise, la run en cours de sa file passe de côté à son tour.</span>
        <button v-if="dto.canEdit" type="button" class="nz-btn nz-btn-sm" :disabled="busy" @click="resume">
          <Icon name="lucide:play" class="size-3.5" aria-hidden="true" />Reprendre la run
        </button>
      </div>

      <!-- The run is read after mount, so `inApp` is already known here. -->
      <template v-if="dto.canEdit && live">
        <NuzlolLiveBand v-if="desktop.inApp" :ingame="!!liveUid" @view="setTab('ingame')" />
        <NuzlolDesktopCallout v-else variant="compact" />
      </template>

      <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-5 md:px-6 md:py-6">
        <NuzlolStarterReveal
          v-if="run.status === 'starter'"
          :options="run.starterOptions"
          :can-edit="dto.canEdit"
          :league-owned="dto.ownedChampions"
          :owner="dto.canEdit ? null : dto.player.nickname"
          :busy="busy"
          @choose="(index, nickname) => act('starter', { index, nickname })"
        />

        <template v-else>
          <NuzlolAdventure v-if="tab === 'adventure'" :dto="dto" :now="now" @open="openUid = $event" @tab="setTab" @game="showGame" />

          <NuzlolInGame v-else-if="tab === 'ingame'" :dto="dto" :live-uid="liveUid" @open="openUid = $event" />

          <NuzlolTeam v-else-if="tab === 'team'" :dto="dto" :busy="busy" @open="openUid = $event" @act="act" />

          <div v-else-if="tab === 'wheel'" class="flex flex-col gap-5">
            <div v-if="!openWheels.length" class="flex flex-col items-center gap-2 rounded-2 border border-dashed border-nz-line-2 px-6 py-12 text-center">
              <h2 class="nz-title m-0 text-[30px]">Aucune roue à tourner</h2>
              <p class="m-0 max-w-[56ch] text-nz-muted">Gagne une game de capture pour en ouvrir une. Les drops arrivent, eux, directement dans la run.</p>
            </div>
            <NuzlolWheel
              v-for="wheel in openWheels"
              :key="wheel.id"
              :wheel="wheel"
              :owned-keys="ownedKeys"
              :skins="dto.ownedSkins ?? {}"
              :league-owned="dto.ownedChampions"
              :owner="dto.canEdit ? null : dto.player.nickname"
              :can-edit="dto.canEdit && live"
              :rerolls="rerolls"
              :busy="busy"
              @spin="(reroll) => act('wheel-spin', { wheelId: wheel.id, reroll })"
              @confirm="(nickname) => act('wheel-confirm', { wheelId: wheel.id, nickname })"
            />
            <section v-if="closedWheels.length" class="nz-panel flex flex-col gap-1 px-4 py-3.5">
              <h2 class="nz-label m-0 mb-2 text-[13px] text-nz-muted">Captures passées</h2>
              <ul class="m-0 flex list-none flex-col p-0">
                <li v-for="wheel in closedWheels" :key="wheel.id" class="flex items-center justify-between gap-3 border-b border-nz-line py-2 text-[13.5px] last:border-b-0">
                  <span class="flex items-center gap-2.5">
                    <span class="size-2 rounded-full" :class="wheel.status === 'done' ? 'bg-nz-gold' : 'bg-nz-faint'" aria-hidden="true" />
                    <span class="nz-cond text-[15px] tracking-[0.04em]">Game {{ wheel.gameNo }}</span>
                    <span :class="wheel.status === 'done' ? 'text-nz-text' : 'text-nz-muted'">{{ wheel.status === 'done' ? wheelChampionName(wheel.resultUid) || 'capturé' : 'relâché' }}</span>
                  </span>
                  <span class="nz-label text-nz-muted">{{ wheel.rerolls ? `${wheel.rerolls} relance${wheel.rerolls > 1 ? 's' : ''}` : '' }}</span>
                </li>
              </ul>
            </section>
          </div>

          <NuzlolMemorial v-else-if="tab === 'memorial'" :dto="dto" :busy="busy" @open="openUid = $event" @act="act" />

          <NuzlolShop v-else-if="tab === 'shop'" :dto="dto" :busy="busy" @act="act" />

          <NuzlolJournal v-else-if="tab === 'journal'" :dto="dto" :focus="focusGame" />

          <section v-else-if="tab === 'rules' && auth.isAdmin && draftRules" class="flex flex-col gap-4">
            <div class="flex flex-col gap-1">
              <p class="nz-kicker m-0 text-nz-gold">Règles de la run</p>
              <p class="m-0 text-[13.5px] text-nz-muted">
                {{ rulesEditable ? 'Les règles s’appliquent aux games à venir.' : 'Lecture seule.' }}
              </p>
            </div>
            <NuzlolRulesForm v-model="draftRules" :disabled="!rulesEditable" :normal="run.mode === 'normal'" />
            <div v-if="rulesEditable" class="flex gap-2">
              <button type="button" class="nz-btn" :disabled="!rulesChanged || busy" :aria-busy="busy || undefined" @click="act('rules', { rules: draftRules })">Enregistrer les règles</button>
              <button type="button" class="nz-btn-ghost" :disabled="!rulesChanged" @click="draftRules = { ...run.rules, prices: { ...run.rules.prices } }">Annuler</button>
            </div>
          </section>
        </template>
      </div>

      <NuzlolChampionSheet
        v-if="openChampion"
        :dto="dto"
        :champion="openChampion"
        :busy="busy"
        @close="openUid = null"
        @act="act"
      />
    </template>
  </div>
</template>
