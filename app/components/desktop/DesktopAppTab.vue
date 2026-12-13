<script setup lang="ts">
import { computed, ref } from 'vue'
import DesktopOverlayPanel from '~/components/desktop/DesktopOverlayPanel.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import type { DesktopRelayEntry, DesktopStatus } from '~/lib/types/desktop'
import { useAuthStore } from '~/stores/auth'
import { formatClock, timeAgo } from '~/utils/date'
import { desktopItemLabel } from '~/utils/desktop'

/** « Application »: the overlays, what waits to be sent and the latest sends. */
const props = defineProps<{
  status: DesktopStatus
  now: number
}>()

const desktop = useDesktopClient()
const authStore = useAuthStore()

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
  desktop.pending.value.map(item => ({
    id: item.id,
    label: desktopItemLabel(item),
    waitsUntil: item.notBefore > props.now ? formatClock(item.notBefore) : null,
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
  desktop.relayLog.value.map(entry => ({
    key: `${entry.item.id}-${entry.at}`,
    time: formatClock(entry.at),
    label: desktopItemLabel(entry.item),
    outcome: OUTCOME_LABELS[entry.outcome],
    outcomeClass: OUTCOME_CLASSES[entry.outcome],
    detail: entry.detail,
  })),
)

const lastRelay = computed(() => (desktop.lastDrainAt.value ? timeAgo(desktop.lastDrainAt.value, props.now) : null))

/** The overlays need League in borderless mode (app 1.5.0 reads it). */
const windowWarning = computed(() => {
  const mode = props.status.windowMode
  if (!mode || mode === 'borderless') return null
  return `League est en mode ${mode === 'fullscreen' ? 'plein écran' : 'fenêtré'} : les overlays ne s'affichent qu'en mode « Sans bordure » (Paramètres › Vidéo).`
})
</script>

<template>
  <div class="grid gap-4">
    <p v-if="windowWarning" class="type-small m-0 flex items-start gap-2 rounded-3 border border-line-strong bg-sunken px-4 py-3 text-ink" role="status">
      {{ windowWarning }}
    </p>

    <DesktopOverlayPanel />

    <UiPanel heading-tag="h3" title="En attente d'envoi">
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

    <UiPanel heading-tag="h3" title="Derniers envois">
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
        <p v-else class="type-small m-0 text-ink-3">Aucun envoi depuis l'ouverture de cette fenêtre.</p>
      </div>
    </UiPanel>

    <p class="type-small m-0 text-ink-3">
      L'application lit le client sans jamais le modifier. Ta liste d'amis reste dans l'application : seuls les
      membres du crew s'affichent ici, et rien n'en est envoyé.
      <NuxtLink to="/changelog?app=desktop" class="font-semibold text-canopy no-underline hover:underline">Nouveautés de l'application</NuxtLink>
    </p>
  </div>
</template>
