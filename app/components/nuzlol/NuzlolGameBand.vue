<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import type { LoLGameParticipantDto } from '~/lib/types/match'
import { isAbortError } from '~/lib/types/error'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { nuzlolGameLink } from '~/utils/lol-nuzlol-games'
import type { NuzlolGameLink } from '~/utils/lol-nuzlol-games'

/**
 * On the match page: the NuzLoL run that recorded this game for the player the page is about, with a
 * link that opens the run's journal on it, and the other crew runs that played it. The API links the game
 * to its runs (`GET /lol/nuzlol/games`), read after mount (anonymous, nothing worth an SSR wait); draws
 * nothing for a game no run of theirs recorded.
 */
const props = defineProps<{
  matchId: string
  participant: LoLGameParticipantDto | undefined
}>()

const gameOnApi = useGameOnLol()
const request = new AbortController()
const links = shallowRef<NuzlolGameLink[]>([])

/** A run belongs to the LoL account it plays on (`run.playerId`), a smurf's included. */
const link = computed(() => links.value.find(l => l.playerId === props.participant?.playerId) ?? null)

const result = computed(() => {
  const l = link.value
  if (!l) return ''
  if (!l.valid) return 'ne compte pas dans la run'
  return l.win ? 'victoire' : 'défaite'
})

const mates = computed(() => {
  const own = link.value
  if (!own) return []
  return links.value.filter(l => l !== own).map(mate => ({
    key: mate.runId,
    to: `/nuzlol/run/${mate.runId}?game=${mate.gameNo}`,
    label: `${mate.owner} · run #${mate.runNumber}`,
    side: own.teamId != null && mate.teamId === own.teamId ? 'allié' : 'adversaire',
    champion: mate.champion,
  }))
})

onMounted(async () => {
  if (!props.participant?.playerId) return
  try {
    links.value = ((await gameOnApi.getNuzlolGameLinks([props.matchId], null, request.signal)) ?? []).map(nuzlolGameLink)
  } catch (error) {
    if (!isAbortError(error)) console.error('[game] Runs NuzLoL indisponibles:', error)
  }
})

onBeforeUnmount(() => request.abort())
</script>

<template>
  <section
    v-if="link"
    aria-labelledby="game-nuzlol"
    class="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-5 border border-line bg-surface p-4 shadow-card sm:px-5"
  >
    <span class="hidden size-10 shrink-0 sm:flex items-center justify-center rounded-3 bg-canopy-soft text-canopy">
      <Icon name="lucide:mountain" class="size-5" aria-hidden="true" />
    </span>
    <div class="flex min-w-0 flex-1 basis-56 flex-col gap-1">
      <p id="game-nuzlol" class="type-label m-0 text-ink-2">NuzLoL · run #{{ link.runNumber }} de {{ link.owner }}</p>
      <p class="m-0 text-[15px] font-[650] text-ink">
        Game {{ link.gameNo }} avec {{ link.champion }} : {{ result }}
      </p>
      <p v-if="link.notes.length" class="type-small m-0 text-ink-2">{{ link.notes.join(' · ') }}</p>
      <p v-if="mates.length" class="type-small m-0 text-ink-2">
        Aussi en run dans cette game :
        <template v-for="(mate, index) in mates" :key="mate.key">
          <NuxtLink :to="mate.to" class="font-semibold text-canopy hover:underline hover:underline-offset-[3px]">{{ mate.label }}</NuxtLink>
          ({{ mate.champion }}, {{ mate.side }}){{ index < mates.length - 1 ? ', ' : '' }}
        </template>
      </p>
    </div>
    <UiButton :to="`/nuzlol/run/${link.runId}?game=${link.gameNo}`" variant="primary" size="sm">
      Voir la run
      <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
    </UiButton>
  </section>
</template>
