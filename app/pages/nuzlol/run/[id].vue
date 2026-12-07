<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from '#app'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useNuzlolBridge } from '~/composables/useNuzlolBridge'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useAuthStore } from '~/stores/auth'
import { useNuzlolStore } from '~/stores/nuzlol'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { timeAgo } from '~/utils/date'
import { NUZLOL_MODE_LABELS, NUZLOL_STATUS_LABELS, nuzlolChampion, nuzlolHeroChampion, nuzlolPlainText, nuzlolSplashArt } from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolActionResultDto, LoLNuzlolRules, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolAdventure from '~/components/nuzlol/NuzlolAdventure.vue'
import NuzlolChampionSheet from '~/components/nuzlol/NuzlolChampionSheet.vue'
import NuzlolJournal from '~/components/nuzlol/NuzlolJournal.vue'
import NuzlolMemorial from '~/components/nuzlol/NuzlolMemorial.vue'
import NuzlolRulesForm from '~/components/nuzlol/NuzlolRulesForm.vue'
import NuzlolShop from '~/components/nuzlol/NuzlolShop.vue'
import NuzlolStarterReveal from '~/components/nuzlol/NuzlolStarterReveal.vue'
import NuzlolTeam from '~/components/nuzlol/NuzlolTeam.vue'
import NuzlolToasts from '~/components/nuzlol/NuzlolToasts.vue'
import NuzlolUnlock from '~/components/nuzlol/NuzlolUnlock.vue'
import NuzlolWheel from '~/components/nuzlol/NuzlolWheel.vue'

/**
 * A run. Read after mount, since what the viewer may do (`canEdit`) depends on the session. The
 * owner's page also drives the local bridge: a game that ends asks the API to sync at once, which
 * the background job would otherwise do within a few minutes.
 */
const route = useRoute()
const api = useGameOnLol()
const store = useNuzlolStore()
const voice = useNuzlolVoice()
const auth = useAuthStore()

const runId = computed(() => Number(route.params.id))
const dto = ref<LoLNuzlolRunDto | null>(null)
const loading = ref(true)
const notFound = ref(false)
const loadError = ref<string | null>(null)
const busy = ref(false)
const syncing = ref(false)
const openUid = ref<string | null>(null)
const now = ref(0)

type Tab = 'adventure' | 'team' | 'wheel' | 'memorial' | 'shop' | 'journal' | 'rules'
const tab = ref<Tab>('adventure')

const requests = new AbortController()
let poll: ReturnType<typeof setInterval> | null = null
let clock: ReturnType<typeof setInterval> | null = null

const run = computed(() => dto.value?.run ?? null)
const live = computed(() => run.value?.status === 'active' || run.value?.status === 'paused')
// Rules are an admin setting: the API refuses the action to anyone else.
const rulesEditable = computed(() => !!dto.value?.canEdit && live.value && auth.isAdmin)
const bridgeEnabled = computed(() => !!dto.value?.canEdit && (live.value || run.value?.status === 'starter'))

const load = async (quiet = false) => {
  if (!quiet) loading.value = true
  loadError.value = null
  try {
    const answer = await api.getNuzlolRun(runId.value, requests.signal)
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
  dto.value = result.run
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
  if (syncing.value) return
  syncing.value = true
  try {
    apply(await api.syncNuzlolRun(runId.value, refresh, requests.signal))
  } catch (error) {
    refuse(error, 'La synchronisation a échoué.')
  } finally {
    syncing.value = false
  }
}

const bridge = useNuzlolBridge(bridgeEnabled, () => { void sync(true) })

onMounted(async () => {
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
  if (poll) clearInterval(poll)
  if (clock) clearInterval(clock)
  requests.abort()
})

watch(runId, () => {
  dto.value = null
  notFound.value = false
  void load()
})

const hero = computed(() => (dto.value ? nuzlolHeroChampion(dto.value) : undefined))
const heroArt = computed(() => (hero.value ? nuzlolSplashArt(hero.value.championId, hero.value.skinNum) : ''))
const openChampion = computed(() => (run.value ? nuzlolChampion(run.value, openUid.value) : undefined))
const ownedKeys = computed(() => run.value?.champions.map(c => c.key) ?? [])
const rerolls = computed(() => run.value?.inventory.reroll ?? 0)
const openWheels = computed(() => run.value?.wheels.filter(w => w.status === 'ready' || w.status === 'spun') ?? [])
const closedWheels = computed(() => (run.value?.wheels.filter(w => w.status === 'done' || w.status === 'released') ?? []).slice().reverse())
const syncedAgo = computed(() => (dto.value?.lastSyncOn && now.value ? timeAgo(dto.value.lastSyncOn, now.value) : null))
const wheelChampionName = (uid: string | null) => (run.value && uid ? nuzlolChampion(run.value, uid)?.name ?? '' : '')

const fallenCount = computed(() => run.value?.champions.filter(c => c.status !== 'alive').length ?? 0)

/** The tab bar, drawn like the standalone app's header tabs; an open wheel gets a pulsing dot. */
interface RunTab { value: Tab, label: string, count?: number, alert?: boolean }
const TABS = computed<RunTab[]>(() => [
  { value: 'adventure', label: 'Aventure' },
  { value: 'team', label: 'Équipe' },
  { value: 'wheel', label: 'Roue', count: openWheels.value.length || undefined, alert: openWheels.value.length > 0 },
  { value: 'memorial', label: 'Mémorial', count: fallenCount.value || undefined },
  { value: 'shop', label: 'Boutique' },
  { value: 'journal', label: 'Journal' },
  // Rules are an admin setting: nobody else even sees them.
  ...(auth.isAdmin ? [{ value: 'rules' as const, label: 'Règles' }] : []),
])

const setTab = (value: string) => {
  if (TABS.value.some(t => t.value === value)) tab.value = value as Tab
}

// The rules tab edits a copy; the run's own rules only change once the API accepts them.
const draftRules = ref<LoLNuzlolRules | null>(null)
watch(() => run.value?.rules, (rules) => {
  draftRules.value = rules ? { ...rules, prices: { ...rules.prices } } : null
}, { immediate: true })
const rulesChanged = computed(() => !!draftRules.value && !!run.value && JSON.stringify(draftRules.value) !== JSON.stringify(run.value.rules))

const abandon = () => {
  if (window.confirm('Abandonner la run ? Elle rejoint le mémorial et ne pourra plus avancer.')) void act('abandon')
}

const releaseWheel = (wheelId: string) => {
  if (window.confirm('Relâcher ce champion ? La capture est perdue.')) void act('wheel-release', { wheelId })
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
      <section class="relative overflow-hidden border-b border-nz-line">
        <div
          v-if="heroArt"
          aria-hidden="true"
          data-photo
          class="absolute inset-0 bg-nz-deep bg-cover bg-no-repeat bg-[position:right_20%] after:absolute after:inset-0 after:bg-scrim-side after:content-['']"
          :style="{ backgroundImage: `url(${heroArt})` }"
        />
        <div aria-hidden="true" class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-nz-bg to-transparent" />
        <div class="relative mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-4 pt-6 pb-8 md:px-6 md:pt-8 md:pb-10 rail:px-8">
          <NuxtLink to="/nuzlol" class="nz-label inline-flex w-fit items-center gap-1 text-nz-muted no-underline hover:text-nz-text">
            <Icon name="lucide:arrow-left" class="size-3.5" />
            NuzLoL
          </NuxtLink>
          <div class="flex flex-col gap-2">
            <p class="nz-kicker m-0 flex flex-wrap items-center gap-x-2 text-nz-red">
              <span v-if="run.status === 'active'" class="nz-ping nz-ping-red size-[7px]" aria-hidden="true" />
              Run #{{ run.number }} · {{ NUZLOL_MODE_LABELS[run.mode] }} · {{ NUZLOL_STATUS_LABELS[run.status] }}
            </p>
            <h1 class="nz-huge m-0 text-nz-text">{{ dto.player.nickname }}</h1>
            <p class="nz-label m-0 flex flex-wrap gap-x-2 text-[12.5px] text-nz-text-2">
              <span><b class="text-nz-text">{{ dto.summary.survived }}</b> game{{ dto.summary.survived > 1 ? 's' : '' }} survécue{{ dto.summary.survived > 1 ? 's' : '' }}</span>
              <span aria-hidden="true">·</span>
              <span><b class="text-nz-text">{{ dto.summary.avgElo || 'rang inconnu' }}</b> en moyenne</span>
              <template v-if="hero">
                <span aria-hidden="true">·</span>
                <span>dernier joué : <b class="text-nz-gold-2">{{ hero.nickname || hero.name }}</b></span>
              </template>
            </p>
          </div>

          <div v-if="dto.canEdit" class="flex flex-wrap items-center gap-2">
            <button v-if="live" type="button" class="nz-btn nz-btn-sm" :disabled="syncing" :aria-busy="syncing || undefined" @click="sync(true)">
              <Icon name="lucide:refresh-cw" class="size-3.5" :class="syncing ? 'animate-spin' : ''" />
              Synchroniser
            </button>
            <button v-if="run.status === 'active'" type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="act('pause')">
              <Icon name="lucide:pause" class="size-3.5" />
              Pause
            </button>
            <button
              v-else-if="run.status === 'paused'"
              type="button"
              class="nz-btn-ghost nz-btn-sm animate-[nz-pulse_1.6s_ease-in-out_infinite] border-nz-gold text-nz-gold-2"
              :disabled="busy"
              @click="act('resume')"
            >
              <Icon name="lucide:play" class="size-3.5" />
              Reprendre
            </button>
            <button v-if="dto.canUndo" type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="act('undo')">
              <Icon name="lucide:undo-2" class="size-3.5" />
              Annuler la dernière étape
            </button>
            <button
              v-if="live || run.status === 'starter'"
              type="button"
              class="nz-btn-ghost nz-btn-sm hover:!border-nz-red hover:text-nz-red-ink"
              :disabled="busy"
              @click="abandon"
            >
              Abandonner
            </button>
            <button
              type="button"
              class="nz-btn-ghost nz-btn-sm ml-auto"
              :class="voice.mode.value === 'voices' ? 'text-nz-gold' : 'text-nz-muted'"
              :aria-pressed="voice.mode.value === 'voices'"
              @click="voice.setMode(voice.mode.value === 'voices' ? 'muted' : 'voices')"
            >
              <Icon :name="voice.mode.value === 'voices' ? 'lucide:volume-2' : 'lucide:volume-x'" class="size-4" />
              {{ VOICE_LABELS[voice.mode.value] }}
            </button>
          </div>

          <p class="m-0 flex flex-wrap items-center gap-2">
            <span v-if="syncedAgo" class="nz-chip rounded-full border-nz-green/45 bg-nz-green/8 px-2.5 py-[5px] text-nz-green">Synchro {{ syncedAgo }}</span>
            <span
              v-if="dto.canEdit"
              class="nz-chip rounded-full px-2.5 py-[5px]"
              :class="!bridge.available.value
                ? 'border-nz-line-2 text-nz-muted'
                : bridge.status.value?.client !== 'connected'
                  ? 'border-nz-amber/45 text-nz-amber'
                  : 'border-nz-green/45 bg-nz-green/8 text-nz-green'"
            >
              Pont local :
              <template v-if="!bridge.available.value">non lancé</template>
              <template v-else-if="bridge.status.value?.client !== 'connected'">client LoL fermé</template>
              <template v-else>connecté{{ bridge.status.value?.summoner?.riotId ? ` (${bridge.status.value.summoner.riotId})` : '' }}</template>
            </span>
            <span v-if="dto.syncMessage" class="text-[12.5px] text-nz-muted">{{ nuzlolPlainText(dto.syncMessage) }}</span>
          </p>
        </div>
      </section>

      <div class="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8 rail:px-8">
        <NuzlolStarterReveal
          v-if="run.status === 'starter'"
          :options="run.starterOptions"
          :can-edit="dto.canEdit"
          :busy="busy"
          @choose="(index, nickname) => act('starter', { index, nickname })"
        />

        <template v-else>
          <nav aria-label="Sections de la run" class="-mt-2 overflow-x-auto border-b border-nz-line [scrollbar-width:none]">
            <ul class="m-0 flex list-none gap-1 p-0">
              <li v-for="t in TABS" :key="t.value">
                <button
                  type="button"
                  class="relative flex h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent px-3 text-[14px] whitespace-nowrap transition-colors duration-150 ease-out nz-label tracking-[0.06em]"
                  :class="tab === t.value ? 'text-nz-text' : 'text-nz-muted hover:text-nz-text'"
                  :aria-current="tab === t.value ? 'page' : undefined"
                  @click="setTab(t.value)"
                >
                  {{ t.label }}
                  <span v-if="t.count" class="nz-num rounded-full bg-nz-panel-2 px-1.5 py-0.5 text-[11px] text-nz-text-2">{{ t.count }}</span>
                  <span v-if="t.alert" class="size-1.5 animate-[nz-pulse_1.4s_ease-in-out_infinite] rounded-full bg-nz-red" aria-hidden="true" />
                  <span v-if="tab === t.value" class="absolute inset-x-2.5 -bottom-px h-0.5 bg-nz-red shadow-[0_0_10px_var(--nz-red)]" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </nav>

          <NuzlolAdventure v-if="tab === 'adventure'" :dto="dto" :live="bridge.live.value" @open="openUid = $event" @tab="setTab" />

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
              :can-edit="dto.canEdit && live"
              :rerolls="rerolls"
              :busy="busy"
              @spin="(reroll) => act('wheel-spin', { wheelId: wheel.id, reroll })"
              @confirm="(nickname) => act('wheel-confirm', { wheelId: wheel.id, nickname })"
              @release="releaseWheel(wheel.id)"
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

          <NuzlolJournal v-else-if="tab === 'journal'" :dto="dto" />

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
