<script setup lang="ts">
import { computed } from 'vue'
import { NUZLOL_MODE_LABELS, NUZLOL_STATUS_LABELS, nuzlolShortName } from '~/utils/lol-nuzlol'
import { tierTint } from '~/utils/lol-tier'
import type { LoLNuzlolRunCardDto } from '~/lib/types'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * A run in a list: the crew leaderboard, a player's runs, the memorial. Its team while it lives, its
 * most played champions once it is over.
 */
const props = withDefaults(defineProps<{
  run: LoLNuzlolRunCardDto
  position?: number | null
  showPlayer?: boolean
  mine?: boolean
}>(), {
  position: null,
  showPlayer: true,
  mine: false,
})

const config = useRuntimeConfig()

const live = computed(() => props.run.status === 'active' || props.run.status === 'paused' || props.run.status === 'starter')
const avatarUrl = computed(() => (props.run.player.profilePictureUrl ? `${config.public.gameOnApiUrl}/player/${props.run.player.id}/pp` : null))
const tier = computed(() => props.run.rank?.tier ?? null)
const champions = computed(() => props.run.team.slice(0, 6))

// The leaderboard score (absent from an API before 2026-12-12): games survived × queue × average elo.
const FIGURE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const score = computed(() => (props.run.summary.score == null ? null : FIGURE.format(props.run.summary.score)))
const survivedLabel = computed(() => {
  const n = props.run.summary.survived
  return `${n} game${n > 1 ? 's' : ''} survécue${n > 1 ? 's' : ''}`
})
const factors = computed(() => {
  const s = props.run.summary
  return s.score == null ? '' : `× ${FIGURE.format(s.queueFactor ?? 1)} file · × ${FIGURE.format(s.eloFactor ?? 1)} elo`
})
</script>

<template>
  <NuxtLink
    :to="`/nuzlol/run/${run.id}`"
    class="nz-panel grid grid-cols-[minmax(0,1fr)] gap-3 p-4 text-nz-text no-underline transition-[border-color] duration-150 ease-out hover:border-nz-gold focus-visible:outline-2 focus-visible:outline-offset-2"
    :class="mine ? '!border-nz-gold/60' : ''"
  >
    <div class="flex min-w-0 items-center gap-3">
      <span v-if="position != null" class="nz-num w-7 shrink-0 text-center text-[26px] text-nz-gold">{{ position }}</span>
      <span v-if="showPlayer" class="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-nz-line-2 bg-nz-bg-2 text-[14px] font-semibold text-nz-text-2">
        <img v-if="avatarUrl" :src="avatarUrl" alt="" class="size-full object-cover">
        <template v-else>{{ run.player.nickname.charAt(0).toUpperCase() }}</template>
      </span>
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span class="flex min-w-0 items-center gap-2">
          <span class="nz-cond truncate text-[21px] tracking-[0.03em]">{{ showPlayer ? run.player.nickname : `Run #${run.number}` }}</span>
          <UiStatus v-if="mine" variant="me" />
          <span v-if="run.won" class="nz-chip shrink-0 border-nz-gold/60 text-[10.5px] text-nz-gold-2">Challenger</span>
          <span
            v-if="run.outdated"
            class="nz-chip shrink-0 border-nz-line-2 text-[10.5px] text-nz-muted"
            title="Créée sous des règles plus anciennes : elle continue avec les siennes."
          >Ancienne version</span>
        </span>
        <span class="nz-label flex min-w-0 items-center gap-1.5 truncate text-nz-muted">
          <span v-if="run.status === 'active'" class="size-[7px] shrink-0 rounded-full bg-nz-red shadow-[0_0_8px_var(--nz-red)]" aria-hidden="true" />
          {{ showPlayer ? `Run #${run.number} · ` : '' }}{{ NUZLOL_MODE_LABELS[run.mode] }} · {{ NUZLOL_STATUS_LABELS[run.status] }}
        </span>
      </span>
      <span v-if="score != null" class="flex shrink-0 flex-col items-end gap-0.5" :title="`${survivedLabel} ${factors}`">
        <span class="nz-num text-[30px]">{{ score }}</span>
        <span class="nz-label text-[10px] text-nz-muted">pts</span>
      </span>
      <span v-else class="flex shrink-0 flex-col items-end gap-0.5">
        <span class="nz-num text-[30px]">{{ run.summary.survived }}</span>
        <span class="nz-label text-[10px] text-nz-muted">{{ survivedLabel }}</span>
      </span>
    </div>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-nz-text-2">
      <span class="inline-flex items-center gap-1.5" :style="{ '--tier': tierTint(tier) ?? undefined }">
        <span class="size-2.5 rounded-full bg-[var(--tier,var(--tier-none))]" />
        <b class="text-nz-text">{{ run.summary.avgElo || 'Rang inconnu' }}</b> <span class="text-nz-muted">en moyenne</span>
      </span>
      <span v-if="score != null"><b class="text-nz-text">{{ survivedLabel }}</b> <span class="text-nz-muted">{{ factors }}</span></span>
      <span><b class="text-nz-green">{{ run.summary.wins }} V</b> · <b class="text-nz-red-ink">{{ run.summary.losses }} D</b></span>
      <span>{{ run.summary.alive }} en vie · {{ run.summary.fallen }} tombé{{ run.summary.fallen > 1 ? 's' : '' }}</span>
      <span v-if="run.summary.shinies" class="nz-chip border-nz-shiny/60 text-nz-shiny">{{ run.summary.shinies }} shiny</span>
    </div>

    <div v-if="champions.length" class="flex gap-1.5 overflow-hidden" role="group" :aria-label="live ? 'Équipe' : 'Champions les plus joués'">
      <NuzlolPortrait
        v-for="c in champions"
        :key="c.uid"
        :champion-id="c.championId"
        :skin-num="c.skinNum"
        :name="nuzlolShortName(c)"
        :shiny="c.shiny"
        :level="c.level"
        :status="c.status"
        size="sm"
      />
    </div>
  </NuxtLink>
</template>
