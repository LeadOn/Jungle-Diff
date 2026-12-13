<script setup lang="ts">
import { computed, ref } from 'vue'
import DesktopChampIcon from '~/components/desktop/DesktopChampIcon.vue'
import DesktopCustomGames from '~/components/desktop/DesktopCustomGames.vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopClientData } from '~/lib/types/desktop'
import { formatQueueShort } from '~/lib/utils/lol'
import { formatClock, formatDayMonth, timeAgo } from '~/utils/date'

/**
 * « Historique »: the client's latest games (app 1.5.0), each linked to its JungleDiff page for a crew account,
 * the custom games to import, and the history catch-up the app runs every ten minutes.
 */
const props = defineProps<{
  client: DesktopClientData
  table: DdragonChampions | null
  playerId: number | null
  historySyncedAt: number | null
  now: number
}>()

const desktop = useDesktopClient()

const games = computed(() =>
  (props.client.games ?? []).map(game => ({
    game,
    queue: game.custom ? 'Personnalisée' : formatQueueShort(game.queueId),
    when: `${formatDayMonth(game.createdAt)} ${formatClock(game.createdAt)}`,
    duration: `${Math.round(game.durationSeconds / 60)} min`,
    link: props.playerId != null && !game.custom && game.complete ? `/game/${game.matchId}/${props.playerId}` : null,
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
const synced = computed(() => (props.historySyncedAt ? timeAgo(props.historySyncedAt, props.now) : null))
</script>

<template>
  <div class="grid gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-3 border border-line bg-surface px-4 py-3">
      <p class="type-small m-0 max-w-[60ch] text-ink-2">
        L'application relit l'historique du client toutes les 10 minutes pour importer les parties qu'elle
        aurait manquées.
        <span class="text-ink-3">{{ synced ? `Dernière lecture ${synced}.` : 'Pas encore lu.' }}</span>
      </p>
      <span class="flex items-center gap-3">
        <span v-if="syncResult" class="type-small text-ink-2" role="status">{{ syncResult }}</span>
        <UiButton variant="secondary" size="sm" :busy="syncing" @click="syncNow">
          <Icon name="lucide:history" class="size-3.5" aria-hidden="true" />
          Synchroniser maintenant
        </UiButton>
      </span>
    </div>

    <UiPanel v-if="client.games" heading-tag="h3" title="Dernières parties du client" :meta="`${games.length} parties`">
      <ul v-if="games.length" class="m-0 grid list-none gap-1.5 px-4 pb-4">
        <li
          v-for="row in games"
          :key="row.game.matchId"
          class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-3 border border-line px-3 py-2"
        >
          <DesktopChampIcon :champion-id="row.game.championId || null" :table="table" size="sm" />
          <span class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span
              v-if="row.game.complete"
              class="inline-flex h-5 items-center rounded-1 px-1.5 text-[11px] font-[650]"
              :class="row.game.win ? 'bg-win-soft text-win-ink' : 'bg-loss-soft text-loss-ink'"
            >
              {{ row.game.win ? 'Victoire' : 'Défaite' }}
            </span>
            <span v-else class="inline-flex h-5 items-center rounded-1 bg-neutral-soft px-1.5 text-[11px] font-[650] text-ink-2">Remake</span>
            <span class="fig text-[0.9375rem] text-ink">{{ row.game.kills }}/{{ row.game.deaths }}/{{ row.game.assists }}</span>
            <span class="truncate text-[0.8125rem] text-ink-2">{{ row.queue }}</span>
            <span class="type-mono text-ink-3">{{ row.when }} · {{ row.duration }}</span>
          </span>
          <NuxtLink
            v-if="row.link"
            :to="row.link"
            class="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-canopy no-underline hover:underline"
            :aria-label="`Voir la partie du ${row.when}`"
          >
            Voir <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
          </NuxtLink>
          <span v-else />
        </li>
      </ul>
      <p v-else class="type-small m-0 px-4 pb-4 text-ink-3">L'historique du client est vide.</p>
    </UiPanel>

    <DesktopCustomGames :client="client" />
  </div>
</template>
