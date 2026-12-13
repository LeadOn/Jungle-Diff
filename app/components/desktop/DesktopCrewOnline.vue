<script setup lang="ts">
import { computed } from 'vue'
import DesktopChampIcon from '~/components/desktop/DesktopChampIcon.vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopFriend } from '~/lib/types/desktop'
import { formatQueueShort } from '~/lib/utils/lol'
import { formatWait } from '~/utils/desktop'
import { crewOnline } from '~/utils/desktop-crew'
import type { CrewOnlineState, CrewRef } from '~/utils/desktop-crew'

/**
 * The crew members among the League friends online (app 1.5.0). Everyone else on the list stays out of sight,
 * and nothing of it leaves the page.
 */
const props = defineProps<{
  friends: DesktopFriend[] | null | undefined
  crew: Map<string, CrewRef>
  table: DdragonChampions | null
  now: number
}>()

const DOTS: Record<CrewOnlineState, 'idle' | 'ok' | 'live'> = { game: 'live', select: 'live', queue: 'ok', online: 'ok', away: 'idle' }

const rows = computed(() =>
  crewOnline(props.friends, props.crew).map(row => ({
    ...row,
    dot: DOTS[row.state],
    detail: [
      row.queueId != null ? formatQueueShort(row.queueId) : null,
      row.since && row.since < props.now ? `depuis ${formatWait((props.now - row.since) / 1000)}` : null,
    ].filter(Boolean).join(' · '),
  })),
)
</script>

<template>
  <UiPanel heading-tag="h2" title="Crew en ligne" title-id="desktop-crew" :meta="friends ? `${rows.length}` : undefined">
    <p v-if="!friends" class="type-small m-0 px-4 pb-4 text-ink-3">
      Les membres du crew connectés s'affichent ici à partir de l'application 1.5.0.
    </p>
    <p v-else-if="!rows.length" class="type-small m-0 px-4 pb-4 text-ink-3">
      Personne du crew n'est connecté, ou ils ne sont pas dans tes amis League.
    </p>
    <ul v-else class="m-0 list-none p-0">
      <li v-for="row in rows" :key="row.riotId" class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-line px-4 py-2.5">
        <UiStatusDot :tone="row.dot" />
        <span class="flex min-w-0 flex-col gap-px">
          <NuxtLink :to="`/summoner/${row.crew.id}`" class="truncate text-[0.8125rem] font-semibold text-ink no-underline hover:underline">
            {{ row.crew.nickname }}
          </NuxtLink>
          <span class="truncate text-[0.75rem] text-ink-3">{{ row.label }}<template v-if="row.detail"> · {{ row.detail }}</template></span>
        </span>
        <DesktopChampIcon v-if="row.championId != null" :champion-id="row.championId" :table="table" size="sm" />
        <span v-else />
      </li>
    </ul>
  </UiPanel>
</template>
