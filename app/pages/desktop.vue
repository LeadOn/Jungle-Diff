<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import DesktopClientPanels from '~/components/desktop/DesktopClientPanels.vue'
import DesktopOverlayPanel from '~/components/desktop/DesktopOverlayPanel.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import type { DesktopRelayEntry } from '~/lib/types/desktop'
import { useAuthStore } from '~/stores/auth'
import { useRuntimeConfig } from '#app'
import { formatClock, timeAgo } from '~/utils/date'
import { DOT_TONES, desktopClientTone, desktopItemLabel, desktopPhaseLabel, formatGameClock } from '~/utils/desktop'

const desktop = useDesktopClient()
const authStore = useAuthStore()
const config = useRuntimeConfig()

/** What the app adds to the site, for the download view. */
const BENEFITS = [
  { icon: 'lucide:shirt', title: 'Tes skins', text: 'Dans NuzLoL, les drops et la roue portent les skins que tu possèdes.' },
  { icon: 'lucide:radio', title: 'En direct', text: 'Pendant ta game, ce qu\'elle vaut pour ta run : capture, drops, build à suivre.' },
  { icon: 'lucide:zap', title: 'Tout de suite', text: 'La partie est importée dès sa fin, et ta run avance sans attendre.' },
  { icon: 'lucide:trending-up', title: 'Tes LP exacts', text: 'Lus dans le client avant et après chaque classée, jamais devinés.' },
  { icon: 'lucide:swords', title: 'Les parties perso', text: 'Importées depuis le client : Riot ne les publie nulle part ailleurs.' },
] as const

// The visitor's system, to word the download button; read after mount.
const system = ref<'macOS' | 'Windows' | null>(null)

useSeoMeta({
  title: 'Application de bureau',
  description: 'L\'application JungleDiff pour macOS et Windows : tes skins, ta partie en direct et tes LP exacts, lus dans le client League of Legends.',
})

// Everything here depends on the window the page runs in: nothing is known on the server, so the
// page renders its content after mount only.
const mounted = ref(false)
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  mounted.value = true
  const agent = navigator.userAgent
  system.value = /Mac/.test(agent) ? 'macOS' : /Windows/.test(agent) ? 'Windows' : null
  clock = setInterval(() => { now.value = Date.now() }, 1000)
})

onBeforeUnmount(() => {
  if (clock) clearInterval(clock)
})

const status = computed(() => desktop.status.value)
const tone = computed(() => desktopClientTone(status.value))
const dotTone = computed(() => DOT_TONES[tone.value])

const stateTitle = computed(() => {
  if (tone.value === 'closed') return 'Client LoL fermé'
  if (tone.value === 'playing') return 'Connecté · en partie'
  return 'Connecté au client LoL'
})

const stateDetail = computed(() => {
  if (tone.value === 'closed') {
    return 'Lance League of Legends : l\'application le détecte toute seule, sans rien à configurer.'
  }
  return desktopPhaseLabel(status.value?.phase ?? null)
})

const live = computed(() => desktop.live.value)

const relaying = ref(false)
const relayNow = async () => {
  relaying.value = true
  try {
    await desktop.drain()
  } finally {
    relaying.value = false
  }
}

const pendingRows = computed(() =>
  desktop.pending.value.map((item) => ({
    id: item.id,
    label: desktopItemLabel(item),
    waitsUntil: item.notBefore > now.value ? formatClock(item.notBefore) : null,
  })),
)

const OUTCOME_LABELS: Record<DesktopRelayEntry['outcome'], string> = {
  done: 'Envoyé',
  refused: 'Refusé',
  retry: 'Nouvel essai',
}

const OUTCOME_CLASSES: Record<DesktopRelayEntry['outcome'], string> = {
  done: 'bg-win-soft text-win-ink',
  refused: 'bg-loss-soft text-loss-ink',
  retry: 'bg-neutral-soft text-ink-2',
}

const logRows = computed(() =>
  desktop.relayLog.value.map((entry) => ({
    key: `${entry.item.id}-${entry.at}`,
    time: formatClock(entry.at),
    label: desktopItemLabel(entry.item),
    outcome: OUTCOME_LABELS[entry.outcome],
    outcomeClass: OUTCOME_CLASSES[entry.outcome],
    detail: entry.detail,
  })),
)

// The history catch-up: every ten minutes in the app, or now.
const syncing = ref(false)
const syncResult = ref<string | null>(null)
const syncNow = async () => {
  syncing.value = true
  syncResult.value = null
  try {
    const queued = await desktop.syncHistory()
    syncResult.value = queued ? `${queued} partie${queued > 1 ? 's' : ''} à envoyer` : 'Rien de nouveau'
  } catch (failure) {
    syncResult.value = typeof failure === 'string' ? failure : 'Le client n\'a pas répondu'
  } finally {
    syncing.value = false
  }
}
const historySynced = computed(() => {
  const at = status.value?.historySyncedAt
  return at ? timeAgo(at, now.value) : null
})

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

const lastRelay = computed(() =>
  desktop.lastDrainAt.value ? timeAgo(desktop.lastDrainAt.value, now.value) : null,
)
</script>

<template>
  <div class="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-4 py-8 md:px-6 md:py-10">
    <header class="flex flex-col gap-2">
      <p class="type-label m-0 text-ink-3">Application de bureau · macOS et Windows</p>
      <h1 class="type-d2 m-0 text-ink">L'application JungleDiff</h1>
      <p class="type-body m-0 max-w-[60ch] text-ink-2">
        Elle lit ton client League of Legends — compte
        connecté, skins, partie en cours, LP exacts, parties personnalisées — et les envoie à JungleDiff
        avec ta session. Elle ne modifie jamais le client.
      </p>
      <NuxtLink to="/changelog?app=desktop" class="type-small inline-flex w-fit items-center gap-1 font-semibold text-canopy no-underline hover:underline hover:underline-offset-[3px]">
        Nouveautés de l'application
        <Icon name="lucide:arrow-right" class="size-3.5 shrink-0" aria-hidden="true" />
      </NuxtLink>
    </header>

    <template v-if="mounted">
      <!-- A plain browser: no native side to report on, so this is where the app is downloaded. -->
      <template v-if="!desktop.inApp">
        <UiPanel heading-tag="h2" title="Télécharge l'application">
          <div class="grid gap-5 px-4 pb-5">
            <p class="type-body m-0 text-ink-2">
              Un navigateur ne peut pas lire le client LoL : l'application JungleDiff, si. C'est le même
              site, dans sa propre fenêtre, avec ta session — et tout ce que le client sait en plus.
            </p>
            <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
              <li v-for="benefit in BENEFITS" :key="benefit.title" class="flex gap-3">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-2 bg-canopy-soft text-canopy">
                  <Icon :name="benefit.icon" class="size-4" aria-hidden="true" />
                </span>
                <span class="flex min-w-0 flex-col gap-0.5">
                  <strong class="text-[0.875rem] font-semibold text-ink">{{ benefit.title }}</strong>
                  <span class="type-small text-ink-2">{{ benefit.text }}</span>
                </span>
              </li>
            </ul>
            <div class="flex flex-wrap items-center gap-3">
              <UiButton variant="primary" size="lg" :href="config.public.desktopDownloadUrl">
                <Icon name="lucide:download" class="size-4" aria-hidden="true" />
                {{ system ? `Télécharger pour ${system}` : 'Télécharger l\'application' }}
              </UiButton>
              <span class="type-small text-ink-3">macOS 11 et plus, Windows 10 et 11 · gratuit</span>
            </div>
          </div>
        </UiPanel>

        <UiPanel heading-tag="h2" title="Première ouverture">
          <ul class="m-0 grid list-none gap-3 px-4 pb-4">
            <li class="type-small text-ink-2">
              <strong class="text-ink">macOS</strong> — l'application n'est pas signée par Apple : la première
              fois, fais un clic droit sur JungleDiff › <em>Ouvrir</em>, puis <em>Ouvrir quand même</em>.
            </li>
            <li class="type-small text-ink-2">
              <strong class="text-ink">Windows</strong> — si SmartScreen s'affiche, choisis
              <em>Informations complémentaires</em> › <em>Exécuter quand même</em>.
            </li>
            <li class="type-small text-ink-2">
              Connecte-toi dans la fenêtre, lance League of Legends : l'application le trouve toute seule.
              Elle ne modifie jamais le client.
            </li>
          </ul>
        </UiPanel>

        <p class="type-small m-0 text-ink-3">
          Sans l'application, le site marche quand même : tes parties arrivent toutes les quelques
          minutes, sans skins possédés, sans suivi en direct et sans LP exacts.
        </p>
      </template>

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

      <template v-else>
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

        <UiPanel heading-tag="h2" title="Client League of Legends" :meta="`App v${status?.appVersion}`">
          <div class="grid gap-4 px-4 pb-4">
            <div class="flex items-center gap-3.5 rounded-3 border border-line bg-sunken px-4 py-3.5">
              <UiStatusDot :tone="dotTone" />
              <div class="flex min-w-0 flex-col gap-0.5" role="status">
                <strong class="type-title text-ink">{{ stateTitle }}</strong>
                <span class="type-small text-ink-2">{{ stateDetail }}</span>
              </div>
            </div>

            <dl v-if="status?.summoner" class="m-0 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt class="type-label text-ink-3">Compte</dt>
                <dd class="m-0 truncate text-[0.875rem] font-semibold text-ink">{{ status.summoner.riotId ?? '—' }}</dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt class="type-label text-ink-3">Serveur</dt>
                <dd class="type-mono m-0 text-ink">{{ status.summoner.platformId ?? '—' }}</dd>
              </div>
              <div v-if="live" class="flex min-w-0 flex-col gap-0.5">
                <dt class="type-label text-ink-3">Partie en cours</dt>
                <dd class="type-mono m-0 text-ink">{{ formatGameClock(live.gameTime) }} · {{ live.enemies.length }} adversaires</dd>
              </div>
            </dl>

            <div v-if="tone !== 'closed'" class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5">
              <p class="type-small m-0 text-ink-2">
                L'application relit l'historique du client toutes les 10 minutes pour importer les parties
                qu'elle aurait manquées.
                <span class="text-ink-3">{{ historySynced ? `Dernière lecture ${historySynced}.` : 'Pas encore lu.' }}</span>
              </p>
              <span class="flex items-center gap-3">
                <span v-if="syncResult" class="type-small text-ink-2" role="status">{{ syncResult }}</span>
                <UiButton variant="secondary" size="sm" :busy="syncing" @click="syncNow">
                  <Icon name="lucide:history" class="size-3.5" aria-hidden="true" />
                  Synchroniser maintenant
                </UiButton>
              </span>
            </div>
          </div>
        </UiPanel>

        <DesktopOverlayPanel />

        <div
          v-if="!authStore.isAuthenticated"
          class="flex flex-wrap items-center justify-between gap-3 rounded-3 border border-line bg-canopy-soft px-4 py-3.5"
        >
          <p class="type-small m-0 text-ink">
            Connecte-toi : sans session, ce que l'application lit reste en attente (6 h au plus).
          </p>
          <UiButton variant="gold" @click="authStore.login()">Se connecter</UiButton>
        </div>

        <UiPanel heading-tag="h2" title="En attente d'envoi">
          <template #actions>
            <UiButton
              variant="secondary"
              size="sm"
              :busy="relaying"
              :disabled="!authStore.isAuthenticated"
              @click="relayNow"
            >
              Envoyer maintenant
            </UiButton>
          </template>
          <div class="px-4 pb-4">
            <ul v-if="pendingRows.length" class="m-0 grid list-none gap-2 p-0">
              <li
                v-for="row in pendingRows"
                :key="row.id"
                class="flex items-center justify-between gap-3 rounded-3 border border-line px-3.5 py-2.5"
              >
                <span class="min-w-0 truncate text-[0.8125rem] font-semibold text-ink">{{ row.label }}</span>
                <span class="type-mono shrink-0 text-ink-3">{{ row.waitsUntil ? `dès ${row.waitsUntil}` : 'au prochain passage' }}</span>
              </li>
            </ul>
            <p v-else class="type-small m-0 text-ink-3">
              Rien en attente.<template v-if="lastRelay"> Dernier passage {{ lastRelay }}.</template>
            </p>
          </div>
        </UiPanel>

        <UiPanel heading-tag="h2" title="Derniers envois">
          <div class="px-4 pb-4">
            <ul v-if="logRows.length" class="m-0 grid list-none gap-2 p-0">
              <li
                v-for="row in logRows"
                :key="row.key"
                class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 rounded-3 border border-line px-3.5 py-2.5"
              >
                <span class="type-mono pt-px text-ink-3">{{ row.time }}</span>
                <span class="flex min-w-0 flex-col gap-0.5">
                  <span class="truncate text-[0.8125rem] font-semibold text-ink">{{ row.label }}</span>
                  <span class="type-small text-ink-2">{{ row.detail }}</span>
                </span>
                <span class="inline-flex h-5 items-center rounded-1 px-1.5 text-[11px] font-[650] whitespace-nowrap" :class="row.outcomeClass">
                  {{ row.outcome }}
                </span>
              </li>
            </ul>
            <p v-else class="type-small m-0 text-ink-3">
              Aucun envoi depuis l'ouverture de cette fenêtre.
            </p>
          </div>
        </UiPanel>

        <DesktopClientPanels v-if="desktop.clientConnected.value" />
      </template>
    </template>

    <div v-else class="grid gap-4" aria-hidden="true">
      <UiSkeleton class="h-36 w-full rounded-5" />
      <UiSkeleton class="h-28 w-full rounded-5" />
    </div>
  </div>
</template>
