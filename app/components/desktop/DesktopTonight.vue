<script setup lang="ts">
import { computed } from 'vue'
import type { DesktopClientGame } from '~/lib/types/desktop'
import { tonightGames } from '~/utils/desktop'
import type { LpStakes } from '~/utils/lol-lp-stakes'

/**
 * « Ce soir »: the day's games from the client's history (app 1.5.0), oldest left, and what the next Solo/Duo
 * game is worth at the recent pace, from the LP JungleDiff measured.
 */
const props = defineProps<{
  games: DesktopClientGame[] | undefined
  stakes: LpStakes | null
  now: number
}>()

const tonight = computed(() => [...tonightGames(props.games, props.now)].reverse())
const wins = computed(() => tonight.value.filter(game => game.win).length)
const losses = computed(() => tonight.value.length - wins.value)
</script>

<template>
  <UiPanel heading-tag="h2" title="Ce soir" title-id="desktop-tonight">
    <div class="grid gap-3 px-4 pb-4">
      <template v-if="games">
        <p v-if="tonight.length" class="m-0 flex items-baseline gap-2">
          <span class="fig text-[1.75rem] text-ink">{{ wins }}<span class="text-ink-3">–</span>{{ losses }}</span>
          <span class="type-small text-ink-2">{{ tonight.length }} partie{{ tonight.length > 1 ? 's' : '' }} aujourd'hui</span>
        </p>
        <p v-else class="type-small m-0 text-ink-3">Aucune partie aujourd'hui.</p>
        <ol v-if="tonight.length" class="m-0 flex list-none flex-wrap gap-1 p-0" aria-label="Résultats du jour, la plus ancienne d'abord">
          <li
            v-for="game in tonight"
            :key="game.matchId"
            class="inline-flex size-6 items-center justify-center rounded-1 text-[11px] font-[650]"
            :class="game.win ? 'bg-win-soft text-win-ink' : 'bg-loss-soft text-loss-ink'"
            :title="`${game.kills}/${game.deaths}/${game.assists}`"
          >
            {{ game.win ? 'V' : 'D' }}
          </li>
        </ol>
      </template>
      <p v-else class="type-small m-0 text-ink-3">Le bilan du jour se lit dans l'historique du client, à partir de l'application 1.5.0.</p>

      <div v-if="stakes" class="grid gap-1 border-t border-line pt-3">
        <span class="type-label text-ink-3">Prochaine Solo/Duo</span>
        <p class="m-0 flex items-baseline gap-3">
          <span v-if="stakes.gain != null" class="fig text-[1.25rem] text-win-ink">+{{ stakes.gain }}</span>
          <span v-if="stakes.loss != null" class="fig text-[1.25rem] text-loss-ink">−{{ stakes.loss }}</span>
          <span class="type-small text-ink-3">LP en moyenne sur tes {{ stakes.games }} dernières mesurées</span>
        </p>
      </div>
    </div>
  </UiPanel>
</template>
