<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LoLNuzlolRunCardDto } from '~/lib/types'
import { nuzlolRunInProgress } from '~/utils/lol-nuzlol'
import NuzlolRunCard from './NuzlolRunCard.vue'

/**
 * The NuzLoL tab of a summoner profile: the player's runs in progress first (one per queue at most),
 * then those set aside, then the latest ended ones, the rest on demand. Read-only — every card opens
 * the run page. Wears the NuzLoL skin inside the Canopée page, as a stage of its own.
 */
const props = defineProps<{
  runs: LoLNuzlolRunCardDto[] | null
  loading: boolean
  failed: boolean
  /** Whose runs these are, as the profile names them. */
  owner: string
}>()

const emit = defineEmits<{ (e: 'retry'): void }>()

const all = computed(() => props.runs ?? [])
const inProgress = computed(() => all.value.filter(nuzlolRunInProgress))
const parked = computed(() => all.value.filter(run => run.status === 'parked'))
const past = computed(() => all.value.filter(run => !nuzlolRunInProgress(run) && run.status !== 'parked'))

// The API lists runs newest first, like /nuzlol's memorial.
const PAST_SHOWN = 3
const pastAll = ref(false)
const pastRuns = computed(() => (pastAll.value ? past.value : past.value.slice(0, PAST_SHOWN)))
const pastHidden = computed(() => past.value.length - PAST_SHOWN)

const headline = computed(() => {
  const n = inProgress.value.length
  if (n === 0) return 'Aucune run en cours'
  return n > 1 ? `${n} runs en cours` : '1 run en cours'
})
</script>

<template>
  <section aria-labelledby="profile-nuzlol" class="nz-skin nz-stage @container flex flex-col gap-6 rounded-5 p-5 text-nz-text md:p-7">
    <header class="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
      <div class="flex min-w-0 flex-col gap-2">
        <span class="nz-kicker text-nz-gold">NuzLoL</span>
        <h2 id="profile-nuzlol" class="nz-title m-0">{{ loading && !runs ? 'Runs NuzLoL' : headline }}</h2>
      </div>
      <NuxtLink to="/nuzlol" class="nz-btn-ghost nz-btn-sm no-underline">
        Ouvrir NuzLoL
        <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
      </NuxtLink>
    </header>

    <p v-if="loading && !runs" class="m-0 inline-flex items-center gap-2 text-[14px] text-nz-text-2" aria-busy="true">
      <Icon name="lucide:refresh-cw" class="size-4 animate-spin" aria-hidden="true" />
      Chargement des runs…
    </p>

    <div v-else-if="failed && !runs" role="alert" class="nz-panel-red flex flex-wrap items-center justify-between gap-3 p-4">
      <p class="m-0 text-[14px] text-nz-text">Les runs NuzLoL n'ont pas pu être chargées.</p>
      <button type="button" class="nz-btn nz-btn-sm" @click="emit('retry')">Réessayer</button>
    </div>

    <p v-else-if="all.length === 0" class="m-0 text-[14px] text-nz-text-2">
      {{ owner }} n'a encore lancé aucune run NuzLoL.
    </p>

    <template v-else>
      <section v-if="inProgress.length" class="flex flex-col gap-3">
        <h3 class="nz-label m-0 text-[13px] text-nz-muted">En cours{{ inProgress.length > 1 ? ' · une par file' : '' }}</h3>
        <div class="grid gap-3 @min-[720px]:grid-cols-2">
          <NuzlolRunCard v-for="run in inProgress" :key="run.id" :run="run" :show-player="false" />
        </div>
      </section>
      <p v-else class="m-0 text-[14px] text-nz-text-2">
        Pas de run en cours en ce moment{{ past.length || parked.length ? ' : les précédentes sont ci-dessous.' : '.' }}
      </p>

      <section v-if="parked.length" class="flex flex-col gap-3">
        <h3 class="nz-label m-0 text-[13px] text-nz-muted">Mises de côté <span class="text-nz-text-2">· {{ parked.length }}</span></h3>
        <div class="grid gap-3 @min-[720px]:grid-cols-2">
          <NuzlolRunCard v-for="run in parked" :key="run.id" :run="run" :show-player="false" />
        </div>
      </section>

      <section v-if="past.length" class="flex flex-col gap-3">
        <h3 class="nz-label m-0 text-[13px] text-nz-muted">Terminées <span class="text-nz-text-2">· {{ past.length }}</span></h3>
        <div class="grid gap-3 @min-[720px]:grid-cols-2 @min-[1080px]:grid-cols-3">
          <NuzlolRunCard v-for="run in pastRuns" :key="run.id" :run="run" :show-player="false" />
        </div>
        <button
          v-if="pastHidden > 0"
          type="button"
          class="nz-btn-ghost nz-btn-sm self-start"
          :aria-expanded="pastAll"
          @click="pastAll = !pastAll"
        >
          <Icon :name="pastAll ? 'lucide:chevron-up' : 'lucide:chevron-down'" class="size-3.5" aria-hidden="true" />
          {{ pastAll ? `Seulement les ${PAST_SHOWN} dernières` : `Voir les ${pastHidden} autre${pastHidden > 1 ? 's' : ''}` }}
        </button>
      </section>
    </template>
  </section>
</template>
