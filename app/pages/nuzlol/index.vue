<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAsyncData } from '#app'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useAuthStore } from '~/stores/auth'
import { useNuzlolStore } from '~/stores/nuzlol'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { NUZLOL_MODE_LABELS, nuzlolSplashArt } from '~/utils/lol-nuzlol'
import type { LoLNuzlolMeDto, LoLNuzlolMode, LoLNuzlolRules } from '~/lib/types'
import NuzlolDesktopCallout from '~/components/nuzlol/NuzlolDesktopCallout.vue'
import NuzlolRulesForm from '~/components/nuzlol/NuzlolRulesForm.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import NuzlolRunCard from '~/components/nuzlol/NuzlolRunCard.vue'

/**
 * NuzLoL's hub: the crew leaderboard (anonymous upstream, so server-rendered), and for a signed-in
 * member their current run or the form that starts one, then their past runs. Everything that
 * depends on the viewer is read after mount.
 */
const desktop = useDesktopClient()
const api = useGameOnLol()
const auth = useAuthStore()
const store = useNuzlolStore()

const requests = new AbortController()
const me = ref<LoLNuzlolMeDto | null>(null)
const meLoading = ref(true)
const meError = ref<string | null>(null)

const mode = ref<LoLNuzlolMode>('solo')
const rules = ref<LoLNuzlolRules | null>(null)
const showRules = ref(false)
const creating = ref(false)
const createError = ref<string | null>(null)

/** The queue picker, drawn as the standalone app's mode cards. */
const MODE_HINTS: Record<LoLNuzlolMode, string> = {
  solo: 'Seules tes games classées Solo/Duo comptent.',
  flex: 'Seules tes games classées Flex comptent.',
  normal: 'Rang virtuel, estimé depuis ton MMR.',
}
const MODES = (['solo', 'flex', 'normal'] as const).map(value => ({ value, label: NUZLOL_MODE_LABELS[value], hint: MODE_HINTS[value] }))

const loadMe = async () => {
  meLoading.value = true
  meError.value = null
  try {
    await auth.initAuth()
    if (!auth.isAuthenticated) {
      me.value = null
      return
    }
    const [answer] = await Promise.all([api.getNuzlolMe(requests.signal), store.fetchMeta(requests.signal)])
    me.value = answer
    rules.value = { ...answer.defaultRules, prices: { ...answer.defaultRules.prices } }
  } catch (error) {
    if (isAbortError(error)) return
    console.error('[nuzlol] Profil NuzLoL indisponible:', error)
    meError.value = 'Ton profil NuzLoL n’a pas pu être lu.'
  } finally {
    meLoading.value = false
  }
}

onMounted(loadMe)
onBeforeUnmount(() => requests.abort())

const { data: leaderboard, status: leaderboardStatus, refresh: refreshLeaderboard } = await useAsyncData(
  'nuzlol-leaderboard',
  () => api.getNuzlolLeaderboard(),
  { default: () => [] },
)

useSeoMeta({
  title: 'NuzLoL',
  description: 'Le Nuzlocke de League of Legends du crew : un starter, des captures, et chaque défaite coûte un champion.',
})

/** The hero's backdrop: the lead champion of the three best runs, side by side. */
const heroArts = computed(() => (leaderboard.value ?? [])
  .map(entry => entry.bestRun.team[0])
  .filter((c): c is NonNullable<typeof c> => !!c)
  .slice(0, 3)
  .map(c => ({ key: c.uid, url: nuzlolSplashArt(c.championId, c.skinNum) })))

// Several runs, one played per queue (an API before 2026-12-09 only names one).
const activeIds = computed(() => me.value?.activeRunIds ?? (me.value?.activeRunId != null ? [me.value.activeRunId] : []))
const activeRuns = computed(() => (me.value?.runs ?? []).filter(r => activeIds.value.includes(r.id)))
const parkedRuns = computed(() => (me.value?.runs ?? []).filter(r => r.status === 'parked'))
const pastRuns = computed(() => (me.value?.runs ?? []).filter(r => !activeIds.value.includes(r.id) && r.status !== 'parked'))
// The memorial shows the latest ended runs (the API lists them newest first); the rest on demand.
const MEMORIAL_SHOWN = 3
const memorialAll = ref(false)
const memorialRuns = computed(() => (memorialAll.value ? pastRuns.value : pastRuns.value.slice(0, MEMORIAL_SHOWN)))
const memorialHidden = computed(() => pastRuns.value.length - MEMORIAL_SHOWN)
const playedIn = (m: LoLNuzlolMode) => activeRuns.value.find(r => r.mode === m) ?? null

const resuming = ref<number | null>(null)
const resumeError = ref<string | null>(null)
const resume = async (id: number) => {
  const run = parkedRuns.value.find(r => r.id === id)
  if (!run || resuming.value != null) return
  const current = playedIn(run.mode)
  if (current && !window.confirm(`Reprendre la run #${run.number} met de côté ta run #${current.number} (${NUZLOL_MODE_LABELS[run.mode]}). Continuer ?`)) return
  resuming.value = id
  resumeError.value = null
  try {
    await api.actOnNuzlolRun(id, 'activate', {}, requests.signal)
    await navigateTo(`/nuzlol/run/${id}`)
  } catch (error) {
    if (isAbortError(error)) return
    const status = errorStatusCode(error)
    resumeError.value = status >= 400 && status < 500 && error instanceof Error ? error.message : 'La run n’a pas pu être reprise. Réessaie dans un instant.'
  } finally {
    resuming.value = null
  }
}

const create = async () => {
  if (!rules.value || creating.value) return
  const current = playedIn(mode.value)
  if (current && !window.confirm(`Commencer une nouvelle run met de côté ta run #${current.number} (${NUZLOL_MODE_LABELS[mode.value]}) : tu pourras la reprendre. Continuer ?`)) return
  creating.value = true
  createError.value = null
  try {
    // Only an admin's rules are sent; the API ignores anyone else's anyway.
    const dto = await api.createNuzlolRun(auth.isAdmin ? { mode: mode.value, rules: rules.value } : { mode: mode.value }, requests.signal)
    await navigateTo(`/nuzlol/run/${dto.run.id}`)
  } catch (error) {
    if (isAbortError(error)) return
    const status = errorStatusCode(error)
    createError.value = status === 409 || status === 503 || status === 400
      ? (error instanceof Error ? error.message : 'La run n’a pas pu être créée.')
      : 'La run n’a pas pu être créée. Réessaie dans un instant.'
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <div class="nz-skin nz-stage -mt-7 -mb-12 mx-[calc(50%-50vw)] min-h-[80vh] md:-mt-9 md:-mb-14">
    <!-- The NuzLoL stage runs edge to edge, between the site header and the footer. -->
    <div class="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 pt-6 pb-12 md:px-6 md:pt-8 rail:px-8">
      <header class="relative flex items-center overflow-hidden rounded-[12px] border border-nz-line-2 bg-nz-deep" :class="heroArts.length ? 'min-h-[min(52vh,460px)]' : 'nz-card-back min-h-[280px]'">
        <div v-if="heroArts.length" aria-hidden="true" class="absolute inset-0 grid" :style="{ gridTemplateColumns: `repeat(${heroArts.length}, minmax(0, 1fr))` }" data-photo>
          <div v-for="art in heroArts" :key="art.key" class="bg-nz-panel bg-cover bg-[position:50%_20%]" :style="{ backgroundImage: `url(${art.url})` }" />
        </div>
        <div aria-hidden="true" class="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklch,var(--nz-deep)_96%,transparent)_0%,color-mix(in_oklch,var(--nz-deep)_84%,transparent)_42%,color-mix(in_oklch,var(--nz-deep)_25%,transparent)_100%),linear-gradient(0deg,color-mix(in_oklch,var(--nz-deep)_80%,transparent),transparent_40%)]" />
        <div class="relative flex max-w-[760px] flex-col gap-4 p-[clamp(24px,4vw,56px)]">
          <p class="nz-kicker m-0 text-nz-red">Nuzlocke · League of Legends</p>
          <h1 class="nz-huge m-0 text-[clamp(3.5rem,2rem+5vw,6rem)]">NuzLoL</h1>
          <p class="m-0 max-w-[62ch] text-[15px] text-nz-text-2">
            Un starter tiré au sort, des champions à capturer en gagnant, et chaque défaite coûte le champion joué.
            Tes vraies games font avancer la run : JungleDiff les lit après chaque partie.
          </p>
        </div>
      </header>

      <!-- A browser cannot tell from the server whether it is the app's window. -->
      <ClientOnly>
        <NuzlolDesktopCallout v-if="!desktop.inApp" />
      </ClientOnly>

      <ClientOnly>
        <section v-if="meLoading" class="flex flex-col gap-3" aria-busy="true">
          <UiSkeleton class="h-6 w-48" />
          <UiSkeleton class="h-32 w-full rounded-2" />
        </section>

        <UiErrorState v-else-if="meError" title="Profil indisponible" :description="meError" retry-label="Réessayer" @retry="loadMe" />

        <section v-else-if="!auth.isAuthenticated" class="nz-panel-gold flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 class="nz-cond m-0 text-[26px]">Lance ta run</h2>
            <p class="m-0 mt-1 text-[14px] text-nz-text-2">Connecte-toi avec ton compte du crew pour démarrer une run. Celles des autres se lisent sans compte.</p>
          </div>
          <button type="button" class="nz-btn" @click="auth.login()">Se connecter</button>
        </section>

        <section v-else-if="me && !me.hasRiotAccount" class="nz-panel-red p-5">
          <h2 class="nz-cond m-0 text-[26px]">Il manque ton Riot ID</h2>
          <p class="m-0 mt-1 text-[14px] text-nz-text-2">NuzLoL lit tes games depuis ton compte Riot : renseigne ton Riot ID dans tes paramètres.</p>
          <NuxtLink to="/settings" class="nz-btn-ghost mt-3">Mes paramètres</NuxtLink>
        </section>

        <template v-else-if="me">
          <section v-if="activeRuns.length" class="flex flex-col gap-3">
            <h2 class="nz-label m-0 text-[13px] text-nz-muted">{{ activeRuns.length > 1 ? 'Tes runs en cours · une par file' : 'Ta run en cours' }}</h2>
            <div class="grid gap-3 md:grid-cols-2">
              <NuzlolRunCard v-for="run in activeRuns" :key="run.id" :run="run" :show-player="false" />
            </div>
          </section>

          <section v-if="parkedRuns.length" class="flex flex-col gap-3">
            <h2 class="nz-label m-0 text-[13px] text-nz-muted">Mises de côté</h2>
            <p class="m-0 -mt-1 text-[12.5px] text-nz-muted">Elles ne prennent aucune game. Reprise, une run ignore les games jouées pendant sa pause.</p>
            <p v-if="resumeError" role="alert" class="m-0 text-[13px] text-nz-red-ink">{{ resumeError }}</p>
            <div class="grid gap-3 md:grid-cols-2">
              <div v-for="run in parkedRuns" :key="run.id" class="flex flex-col gap-2">
                <NuzlolRunCard :run="run" :show-player="false" />
                <button
                  type="button"
                  class="nz-btn-ghost nz-btn-sm w-fit"
                  :disabled="resuming != null"
                  :aria-busy="resuming === run.id || undefined"
                  @click="resume(run.id)"
                >
                  <Icon name="lucide:play" class="size-3.5" aria-hidden="true" />
                  Reprendre la run #{{ run.number }}
                </button>
              </div>
            </div>
          </section>

          <section class="nz-panel flex flex-col gap-4 p-5 md:p-6">
            <div class="flex flex-col gap-1">
              <p class="nz-kicker m-0 text-nz-gold">Nouvelle run</p>
              <h2 class="nz-title m-0 text-[36px]">Choisis ta file</h2>
              <p class="m-0 text-[13px] text-nz-muted">
                Seules les games de la file choisie comptent. En normale, le rang est virtuel (MMR estimé).
                Une run jouée par file : une nouvelle run met de côté celle de sa file, sans rien perdre.
              </p>
            </div>

            <div role="radiogroup" aria-label="File de la run" class="grid gap-2.5 sm:grid-cols-3">
              <label v-for="option in MODES" :key="option.value" class="group relative cursor-pointer">
                <input v-model="mode" type="radio" name="nz-mode" :value="option.value" class="peer absolute opacity-0">
                <span
                  class="flex h-full flex-col gap-1 rounded-2 border border-nz-line-2 bg-nz-panel-2 px-3.5 py-3 transition-[border-color,background-color] duration-150 ease-out group-hover:border-nz-gold/45 peer-checked:border-nz-gold peer-checked:bg-nz-gold/10 peer-checked:shadow-[inset_0_0_0_1px_var(--nz-gold)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-nz-gold"
                >
                  <b class="nz-cond text-[17px] tracking-[0.05em] uppercase">{{ option.label }}</b>
                  <small class="text-[12px] text-nz-muted">{{ option.hint }}</small>
                </span>
              </label>
            </div>

            <!-- Rules are an admin setting: everyone else starts on the defaults without seeing them. -->
            <button
              v-if="auth.isAdmin"
              type="button"
              class="nz-link nz-label w-fit cursor-pointer border-0 bg-transparent p-0 text-[12.5px]"
              :aria-expanded="showRules"
              @click="showRules = !showRules"
            >
              {{ showRules ? 'Masquer les règles' : 'Ajuster les règles' }}
            </button>
            <NuzlolRulesForm v-if="auth.isAdmin && showRules && rules" v-model="rules" :normal="mode === 'normal'" />

            <p v-if="createError" role="alert" class="m-0 text-[13px] text-nz-red-ink">{{ createError }}</p>
            <div class="flex flex-wrap items-center gap-3">
              <button type="button" class="nz-btn nz-btn-lg" :disabled="!rules || creating" :aria-busy="creating || undefined" @click="create">
                <Icon name="lucide:mountain" class="size-4" aria-hidden="true" />
                Tirer mes starters
              </button>
              <span v-if="me.ownedSkins != null" class="text-[12.5px] text-nz-muted">{{ me.ownedSkins }} skins lus depuis ton client LoL</span>
            </div>
          </section>

          <section v-if="pastRuns.length" class="flex flex-col gap-3">
            <h2 class="nz-label m-0 text-[13px] text-nz-muted">Mémorial <span class="text-nz-text-2">· {{ pastRuns.length }}</span></h2>
            <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <NuzlolRunCard v-for="run in memorialRuns" :key="run.id" :run="run" :show-player="false" />
            </div>
            <button
              v-if="memorialHidden > 0"
              type="button"
              class="nz-btn-ghost nz-btn-sm self-start"
              :aria-expanded="memorialAll"
              @click="memorialAll = !memorialAll"
            >
              <Icon :name="memorialAll ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="size-3.5" aria-hidden="true" />
              {{ memorialAll ? `Seulement les ${MEMORIAL_SHOWN} dernières` : `Voir les ${memorialHidden} autre${memorialHidden > 1 ? 's' : ''}` }}
            </button>
          </section>
        </template>

        <template #fallback>
          <UiSkeleton class="h-32 w-full rounded-2" />
        </template>
      </ClientOnly>

      <section class="flex flex-col gap-3" aria-labelledby="nz-ladder-title">
        <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <h2 id="nz-ladder-title" class="nz-title m-0 text-[36px]">Classement du crew</h2>
          <span class="nz-label text-nz-muted">Meilleure run de chacun, au score</span>
        </div>
        <p class="m-0 text-[13px] text-nz-muted">
          1 point par game survécue, × 1 en Normale, × 1,5 en Flex, × 2 en Solo/Duo, puis × l’elo moyen : 1 en Fer,
          0,5 de plus par palier (5,5 en Challenger ; 1 en Normale, sans elo lisible).
        </p>
        <UiErrorState
          v-if="leaderboardStatus === 'error'"
          title="Classement indisponible"
          description="L’API n’a pas répondu."
          retry-label="Réessayer"
          @retry="refreshLeaderboard()"
        />
        <div v-else-if="leaderboardStatus === 'success' && !leaderboard.length" class="flex flex-col items-center gap-2 rounded-2 border border-dashed border-nz-line-2 px-6 py-12 text-center">
          <h3 class="nz-title m-0 text-[30px]">Personne n’a encore lancé de run</h3>
          <p class="m-0 text-nz-muted">Le premier à partir pose le premier drapeau.</p>
        </div>
        <div v-else class="grid gap-3 md:grid-cols-2">
          <NuzlolRunCard
            v-for="entry in leaderboard"
            :key="entry.player.id"
            :run="entry.bestRun"
            :position="entry.position"
            :mine="!!me && entry.player.id === me.playerId"
          />
        </div>
      </section>
    </div>
  </div>
</template>
