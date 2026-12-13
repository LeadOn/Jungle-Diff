<script setup lang="ts">
import { computed } from 'vue'
import LolRankEmblem from '~/components/lol/LolRankEmblem.vue'
import MasteryAside from '~/components/lol/MasteryAside.vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { DesktopClientData, DesktopClientProfile } from '~/lib/types/desktop'
import type { LeaguePlayer, LoLMasteryDto } from '~/lib/types'
import { formatDayMonth } from '~/utils/date'
import { challengesLabel } from '~/utils/lol-challenges'
import { tierLabel } from '~/utils/lol-tier'

/**
 * « Compte »: what the client says of the ranks (current, this split's peak, the split before), honor and the
 * split's calendar, then what the API keeps of the account (mastery, challenges). The client's part needs app
 * 1.5.0 beyond the current rank.
 */
const props = defineProps<{
  client: DesktopClientData
  player: LeaguePlayer | null
  mastery: LoLMasteryDto | null
  table: DdragonChampions | null
}>()

const QUEUE_NAMES = { RANKED_SOLO_5x5: 'Solo/Duo', RANKED_FLEX_SR: 'Flex' } as const

const profile = computed<DesktopClientProfile | null>(() => props.client.profile ?? null)

const rankText = (tier: string | null, division: string | null) => (tier ? tierLabel({ tier, rank: division ?? '' }) : null)

const queues = computed(() =>
  props.client.ranked.map((queue) => {
    const games = queue.wins + queue.losses
    const extra = profile.value?.queues.find(entry => entry.queueType === queue.queueType)
    const lines = [
      { label: 'Pic du split', value: rankText(extra?.highestTier ?? null, extra?.highestDivision ?? null) },
      { label: 'Fin du split précédent', value: rankText(extra?.previousEndTier ?? null, extra?.previousEndDivision ?? null) },
      { label: 'Pic du split précédent', value: rankText(extra?.previousHighestTier ?? null, extra?.previousHighestDivision ?? null) },
    ].filter((line): line is { label: string, value: string } => line.value != null)
    return {
      key: queue.queueType,
      name: QUEUE_NAMES[queue.queueType],
      label: queue.tier ? `${tierLabel({ tier: queue.tier, rank: queue.division })} · ${queue.leaguePoints} LP` : 'Non classé',
      rank: { tier: queue.tier, rank: queue.division, leaguePoints: queue.leaguePoints },
      record: games ? `${queue.wins} V – ${queue.losses} D · ${Math.round((queue.wins / games) * 100)} %` : 'Aucune partie',
      provisional: queue.provisionalGamesRemaining,
      decay: queue.decayDays ?? null,
      lines,
    }
  }),
)

const season = computed(() => {
  const value = profile.value?.season
  if (!value) return null
  const split = value.split && value.totalSplits ? `Split ${value.split} sur ${value.totalSplits}` : 'Split en cours'
  return `${split} · se termine le ${formatDayMonth(value.end)}`
})

const HONOR_TEXT = ['Honneur 0 : comportement sanctionné', 'Honneur 1', 'Honneur 2', 'Honneur 3', 'Honneur 4', 'Honneur 5']
const honor = computed(() => {
  const value = profile.value?.honor
  if (!value) return null
  return {
    level: value.level,
    label: HONOR_TEXT[value.level] ?? `Honneur ${value.level}`,
    checkpoint: value.checkpoint,
  }
})

const challenges = computed(() => (props.player ? challengesLabel(props.player) : null))
</script>

<template>
  <div class="grid gap-4">
    <UiPanel heading-tag="h3" title="Classement" :meta="season ?? 'lu dans le client'">
      <div class="grid gap-3 px-4 pb-4 @min-[560px]:grid-cols-2">
        <div v-for="queue in queues" :key="queue.key" class="flex flex-col gap-3 rounded-3 border border-line px-3.5 py-3">
          <div class="flex items-center gap-3">
            <LolRankEmblem :rank="queue.rank" size="lg" icon-only />
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="type-label text-ink-3">{{ queue.name }}</span>
              <strong class="text-[0.875rem] font-[650]" :class="queue.rank.tier ? 'text-ink' : 'text-ink-3'">{{ queue.label }}</strong>
              <span class="type-mono text-ink-3">
                {{ queue.record }}<template v-if="queue.provisional"> · {{ queue.provisional }} de placement</template>
              </span>
            </div>
          </div>
          <dl v-if="queue.lines.length || queue.decay != null" class="m-0 grid gap-1 border-t border-line pt-2.5">
            <div v-for="line in queue.lines" :key="line.label" class="flex justify-between gap-3 text-[0.8125rem]">
              <dt class="text-ink-3">{{ line.label }}</dt>
              <dd class="m-0 font-semibold text-ink">{{ line.value }}</dd>
            </div>
            <div v-if="queue.decay != null" class="flex justify-between gap-3 text-[0.8125rem]">
              <dt class="text-ink-3">Inactivité</dt>
              <dd class="m-0 font-semibold" :class="queue.decay <= 3 ? 'text-loss-ink' : 'text-ink'">
                {{ queue.decay ? `perte de LP dans ${queue.decay} j` : 'perte de LP en cours' }}
              </dd>
            </div>
          </dl>
        </div>
        <p v-if="!queues.length" class="type-small m-0 text-ink-3">Le client n'a pas donné de classement.</p>
      </div>
    </UiPanel>

    <div class="grid gap-4 @min-[720px]:grid-cols-2">
      <UiPanel heading-tag="h3" title="Honneur et défis">
        <dl class="m-0 grid gap-2.5 px-4 pb-4">
          <div class="flex flex-col gap-0.5">
            <dt class="type-label text-ink-3">Honneur</dt>
            <dd v-if="honor" class="m-0 flex items-center gap-2 text-[0.875rem] text-ink">
              <span class="flex gap-1" aria-hidden="true">
                <span v-for="step in 5" :key="step" class="h-2 w-5 rounded-full" :class="step <= honor.level ? 'bg-canopy' : 'bg-sunken'" />
              </span>
              {{ honor.label }}<template v-if="honor.checkpoint != null"> · palier {{ honor.checkpoint }}</template>
            </dd>
            <dd v-else class="type-small m-0 text-ink-3">Lu par l'application à partir de la 1.5.0.</dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="type-label text-ink-3">Défis</dt>
            <dd class="m-0 text-[0.875rem] text-ink">{{ challenges ?? 'Pas encore lus par JungleDiff.' }}</dd>
          </div>
          <div v-if="player?.lolTitle" class="flex flex-col gap-0.5">
            <dt class="type-label text-ink-3">Titre</dt>
            <dd class="m-0 text-[0.875rem] text-ink">« {{ player.lolTitle }} »</dd>
          </div>
        </dl>
      </UiPanel>

      <MasteryAside v-if="mastery && mastery.champions.length" :mastery="mastery" :champions="table" />
      <UiPanel v-else heading-tag="h3" title="Maîtrise">
        <p class="type-small m-0 px-4 pb-4 text-ink-3">
          {{ player ? 'JungleDiff n\'a pas encore lu la maîtrise de ce compte.' : 'Ce compte n\'est pas suivi par JungleDiff.' }}
        </p>
      </UiPanel>
    </div>
  </div>
</template>
