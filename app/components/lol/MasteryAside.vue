<script setup lang="ts">
import { computed } from 'vue'
import type { LoLMasteryDto } from '~/lib/types'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import { usePatchStore } from '~/stores/patch'
import { getChampionIconUrl } from '~/utils/ddragon'
import { formatMasteryPoints, masteryRows } from '~/utils/lol-mastery'

/**
 * The account's champion mastery, read from Riot by the API every six hours (all time, every queue: not
 * the period of the panels around it). Drawn only once read; the page hides it otherwise.
 */
const props = defineProps<{
  mastery: LoLMasteryDto
  champions: DdragonChampions | null
}>()

const patchStore = usePatchStore()

const rows = computed(() => masteryRows(props.mastery.champions.slice(0, 5), props.champions).map(row => ({
  ...row,
  iconStyle: row.ddragonId ? { backgroundImage: `url('${getChampionIconUrl(row.ddragonId, patchStore.currentPatch)}')` } : {},
})))

const summary = computed(() =>
  `Score ${props.mastery.totalLevel.toLocaleString('fr-FR')} · ${formatMasteryPoints(props.mastery.totalPoints)} pts sur ${props.mastery.championCount} champions`)
</script>

<template>
  <UiPanel title="Maîtrise" title-id="profile-mastery" meta="Toujours">
    <p class="type-small m-0 border-t border-line px-4 py-2.5 text-ink-2">{{ summary }}</p>
    <ol class="m-0 list-none p-0">
      <li
        v-for="(row, index) in rows"
        :key="row.championId"
        class="grid grid-cols-[18px_40px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line px-4 py-2.5"
      >
        <span class="fig text-right text-[0.875rem] text-ink-3">{{ index + 1 }}</span>
        <span class="size-10 rounded-2 bg-sunken bg-[length:112%] bg-center" :style="row.iconStyle" />
        <span class="grid min-w-0 gap-px">
          <b class="truncate text-[0.875rem] font-[640] text-ink">{{ row.name }}</b>
          <span class="truncate text-[0.75rem] text-ink-3">
            Niveau <span class="font-mono tabular-nums">{{ row.level }}</span><template v-if="row.marks"> · {{ row.marks }}</template>
          </span>
        </span>
        <span class="fig text-[1.0625rem] text-ink">{{ row.points }}</span>
      </li>
    </ol>
  </UiPanel>
</template>
