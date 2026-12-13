<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { useGameOnLol } from '~/composables/useGameOnLol'
import type { LoLRankedSeasonsDto, LoLSeasonRankDto } from '~/lib/types'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { adminErrorMessage } from '~/utils/lol-admin'
import { seasonRankLabel } from '~/utils/lol-seasons'
import { APEX_TIERS, TIER_ORDER } from '~/utils/lol-tier'
import AdminButton from './AdminButton.vue'
import AdminResult from './AdminResult.vue'
import AdminRoute from './AdminRoute.vue'

/**
 * One account's split ranks, corrected by hand (`PUT lol/ranked/seasons`). A row written here is the admin's: the
 * League client never overwrites it. A side left without a tier is cleared; both cleared removes the row.
 */
const props = defineProps<{ playerId: number }>()

const api = useGameOnLol()
const seasons = shallowRef<LoLRankedSeasonsDto | null>(null)
const loadError = ref<string | null>(null)
const saving = ref(false)
const result = ref<{ ok: boolean, text: string } | null>(null)
const request = new AbortController()

const QUEUES = [
  { value: 'RANKED_SOLO_5x5', label: 'Solo/Duo' },
  { value: 'RANKED_FLEX_SR', label: 'Flex' },
] as const
const DIVISIONS = ['I', 'II', 'III', 'IV'] as const

const form = reactive({
  queueType: 'RANKED_SOLO_5x5' as string,
  seasonId: null as number | null,
  endTier: '', endDivision: 'I', endLp: '',
  highestTier: '', highestDivision: 'I', highestLp: '',
})

const load = async () => {
  try {
    seasons.value = await api.getSummonerSeasons(props.playerId, request.signal)
  } catch (error) {
    if (isAbortError(error)) return
    loadError.value = errorStatusCode(error) === 404
      ? 'L\'API ne connaît pas encore les saisons (8.12.0).'
      : adminErrorMessage(error, 'Les saisons n\'ont pas pu être lues.')
  }
}

onMounted(load)
onBeforeUnmount(() => request.abort())

/** Every split the API knows for this account, by queue, latest first: what the form offers to correct. */
const splits = computed(() => {
  const queue = seasons.value?.queues.find(entry => entry.queueType === form.queueType)
  return (queue?.seasons ?? []).flatMap(season => season.splits)
})

const describe = (rank: LoLSeasonRankDto | null) => (rank ? seasonRankLabel(rank) : '—')

/** Picking a known split fills the form with what is stored for it. */
const pickSplit = (seasonId: number) => {
  form.seasonId = seasonId
  const split = splits.value.find(entry => entry.seasonId === seasonId)
  form.endTier = split?.end?.tier ?? ''
  form.endDivision = split?.end?.division ?? 'I'
  form.endLp = split?.end?.lp != null ? String(split.end.lp) : ''
  form.highestTier = split?.peak?.tier ?? ''
  form.highestDivision = split?.peak?.division ?? 'I'
  form.highestLp = split?.peak?.lp != null ? String(split.peak.lp) : ''
  result.value = null
}

const lp = (text: string): number | null => {
  const value = Number.parseInt(text, 10)
  return Number.isFinite(value) && value >= 0 ? value : null
}

const canSave = computed(() => form.seasonId != null && form.seasonId > 0 && !saving.value)

const save = async () => {
  if (form.seasonId == null) return
  saving.value = true
  result.value = null
  try {
    seasons.value = await api.updateRankedSeason({
      playerId: props.playerId,
      queueType: form.queueType,
      seasonId: form.seasonId,
      endTier: form.endTier || null,
      endDivision: form.endTier && !APEX_TIERS.has(form.endTier) ? form.endDivision : null,
      endLp: form.endTier ? lp(form.endLp) : null,
      highestTier: form.highestTier || null,
      highestDivision: form.highestTier && !APEX_TIERS.has(form.highestTier) ? form.highestDivision : null,
      highestLp: form.highestTier ? lp(form.highestLp) : null,
    }, request.signal)
    result.value = { ok: true, text: form.endTier || form.highestTier ? 'Split enregistré.' : 'Correction retirée.' }
  } catch (error) {
    if (isAbortError(error)) return
    result.value = {
      ok: false,
      text: errorStatusCode(error) === 400 ? 'L\'API refuse ce rang ou ce split.' : adminErrorMessage(error, 'L\'enregistrement a échoué.'),
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <span class="type-label text-ink-2">Saisons classées</span>
    <p class="m-0 text-[13px] text-pretty text-ink-2">
      Le pic et la fin d'un split, corrigés à la main. Une ligne écrite ici n'est plus jamais réécrite par le client ;
      sans aucun palier, elle est retirée.
    </p>
    <AdminResult v-if="loadError" tone="error">{{ loadError }}</AdminResult>
    <template v-else>
      <div class="grid grid-cols-2 gap-2.5">
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-ink">File</span>
          <select v-model="form.queueType" class="field">
            <option v-for="queue in QUEUES" :key="queue.value" :value="queue.value">{{ queue.label }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-ink">Split (seasonId de Riot)</span>
          <input v-model.number="form.seasonId" type="number" min="1" class="field" placeholder="23 = 2026 · Split 3">
        </label>
      </div>

      <ul v-if="splits.length" class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Splits connus">
        <li v-for="split in splits" :key="split.seasonId">
          <button
            type="button"
            class="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-2 border px-2.5 text-[12px] font-semibold transition-colors duration-120 ease-out"
            :class="form.seasonId === split.seasonId ? 'border-ink bg-ink text-paper' : 'border-line text-ink hover:bg-neutral-soft'"
            :title="`Pic : ${describe(split.peak)} · Fin : ${describe(split.end)}`"
            @click="pickSplit(split.seasonId)"
          >
            {{ split.name }}
          </button>
        </li>
      </ul>

      <div v-for="side in (['highest', 'end'] as const)" :key="side" class="grid grid-cols-[minmax(0,1fr)_88px_88px] items-end gap-2.5">
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-ink">{{ side === 'highest' ? 'Pic' : 'Fin' }}</span>
          <select v-model="form[side === 'highest' ? 'highestTier' : 'endTier']" class="field">
            <option value="">Aucun</option>
            <option v-for="tier in TIER_ORDER" :key="tier" :value="tier">{{ tier }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-ink">Division</span>
          <select
            v-model="form[side === 'highest' ? 'highestDivision' : 'endDivision']"
            class="field"
            :disabled="!form[side === 'highest' ? 'highestTier' : 'endTier'] || APEX_TIERS.has(form[side === 'highest' ? 'highestTier' : 'endTier'])"
          >
            <option v-for="division in DIVISIONS" :key="division" :value="division">{{ division }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-ink">LP</span>
          <input
            v-model="form[side === 'highest' ? 'highestLp' : 'endLp']"
            type="number"
            min="0"
            class="field"
            :disabled="!form[side === 'highest' ? 'highestTier' : 'endTier']"
          >
        </label>
      </div>

      <div class="flex items-center justify-between gap-3">
        <AdminRoute>PUT /lol/ranked/seasons</AdminRoute>
        <AdminButton size="md" :busy="saving" :disabled="!canSave" @click="save">
          {{ saving ? 'Enregistrement…' : 'Enregistrer le split' }}
        </AdminButton>
      </div>
      <AdminResult v-if="result" :tone="result.ok ? 'success' : 'error'">{{ result.text }}</AdminResult>
    </template>
  </div>
</template>

<style scoped>
@reference "../../assets/css/main.css";

.field {
  @apply h-10 min-w-0 rounded-2 border border-line-strong bg-surface px-3 text-sm font-semibold text-ink transition-colors duration-120 ease-out hover:border-ink-3 disabled:opacity-60;
}
</style>
