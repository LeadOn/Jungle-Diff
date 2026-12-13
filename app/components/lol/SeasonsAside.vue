<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LoLRankedSeasonsDto, LoLSeasonRankDto } from '~/lib/types'
import { tierEmblemUrl } from '~/utils/lol-tier'
import { queueSeasons, seasonRankLabel, seasonSourceLabel } from '~/utils/lol-seasons'

/**
 * The account's ranks season by season: each ranked season's peak and end, its splits unfolded on
 * demand. Every value says where it comes from in its tooltip (the League client, JungleDiff's readings,
 * an admin). Drawn only when something is known.
 */
const props = defineProps<{
  seasons: LoLRankedSeasonsDto
}>()

const QUEUES = [
  { id: 'RANKED_SOLO_5x5', label: 'Solo/Duo' },
  { id: 'RANKED_FLEX_SR', label: 'Flex' },
] as const

const available = computed(() => QUEUES.filter(queue => queueSeasons(props.seasons, queue.id).length > 0))
const queue = ref<string>(available.value[0]?.id ?? 'RANKED_SOLO_5x5')
const queueOptions = computed(() => available.value.map(entry => ({ value: entry.id, label: entry.label })))

const open = ref<string | null>(null)

const rows = computed(() => queueSeasons(props.seasons, queue.value).map(season => ({
  key: season.name,
  name: season.name,
  current: season.current,
  peak: season.peak,
  end: season.end,
  lowest: season.lowest,
  splits: season.splits.length > 1 ? season.splits : [],
})))

const tip = (rank: LoLSeasonRankDto) => `${seasonRankLabel(rank)} — ${seasonSourceLabel(rank.source)}`
</script>

<template>
  <UiPanel title="Saisons" title-id="profile-seasons">
    <template #actions>
      <UiSegmented
        v-if="queueOptions.length > 1"
        v-model="queue"
        :options="queueOptions"
        aria-label="File classée"
      />
      <span v-else class="type-small text-ink-2">{{ queueOptions[0]?.label }}</span>
    </template>
    <ol class="m-0 list-none p-0">
      <li v-for="row in rows" :key="row.key" class="border-t border-line px-4 py-2.5">
        <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <span class="flex min-w-0 items-center gap-2">
            <b class="text-[0.875rem] font-[640] text-ink">{{ row.name }}</b>
            <span v-if="row.current" class="rounded-1 bg-canopy-soft px-1.5 py-0.5 text-[11px] font-semibold text-ink">En cours</span>
          </span>
          <button
            v-if="row.splits.length"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 rounded-1 px-1.5 py-0.5 text-[0.75rem] font-semibold text-ink-2 transition-colors duration-[120ms] ease-out hover:bg-neutral-soft hover:text-ink"
            :aria-expanded="open === row.key"
            @click="open = open === row.key ? null : row.key"
          >
            {{ row.splits.length }} splits
            <Icon name="lucide:chevron-down" class="size-3 transition-transform duration-200 ease-out" :class="{ 'rotate-180': open === row.key }" />
          </button>
        </div>
        <dl class="m-0 mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[0.8125rem]">
          <template v-if="row.peak">
            <dt class="text-ink-3">Pic</dt>
            <dd class="m-0 flex min-w-0 items-center gap-1.5 text-ink" :title="tip(row.peak)">
              <UiAppImage :src="tierEmblemUrl(row.peak)" alt="" class="size-5 shrink-0 object-contain" />
              <span class="truncate font-[620]">{{ seasonRankLabel(row.peak) }}</span>
            </dd>
          </template>
          <template v-if="row.end">
            <dt class="text-ink-3">Fin</dt>
            <dd class="m-0 flex min-w-0 items-center gap-1.5 text-ink" :title="tip(row.end)">
              <UiAppImage :src="tierEmblemUrl(row.end)" alt="" class="size-5 shrink-0 object-contain" />
              <span class="truncate">{{ seasonRankLabel(row.end) }}</span>
            </dd>
          </template>
          <template v-if="row.lowest">
            <dt class="text-ink-3">Plus bas</dt>
            <dd class="m-0 truncate text-ink-2" :title="tip(row.lowest)">{{ seasonRankLabel(row.lowest) }}</dd>
          </template>
        </dl>
        <ol v-if="open === row.key" class="m-0 mt-2 grid list-none gap-1.5 rounded-3 bg-sunken p-2.5">
          <li v-for="split in row.splits" :key="split.seasonId" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-[0.75rem]">
            <span class="font-[620] text-ink">{{ split.name }}</span>
            <span class="text-right text-ink-2">
              <span v-if="split.peak" :title="tip(split.peak)">Pic {{ seasonRankLabel(split.peak) }}</span>
              <span v-if="split.end" :title="tip(split.end)"><template v-if="split.peak"> · </template>Fin {{ seasonRankLabel(split.end) }}</span>
            </span>
          </li>
        </ol>
      </li>
    </ol>
  </UiPanel>
</template>
