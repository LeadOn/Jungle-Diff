<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import type { LoLNuzlolRunDto, LoLNuzlolTradeAnswer, LoLNuzlolTradeChampionDto, LoLNuzlolTradeDto, LoLNuzlolTradeOfferRequest } from '~/lib/types'
import NuzlolPortrait from './NuzlolPortrait.vue'

const NuzlolTradeDialog = defineAsyncComponent(() => import('./NuzlolTradeDialog.vue'))

/**
 * The run's trades with other players, for its owner: offering one, then the offers made and received. What a trade
 * moves and whether it may happen is the API's; an offer it cannot accept now carries the API's reason.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  busy?: boolean
  offer: (request: LoLNuzlolTradeOfferRequest) => Promise<boolean>
}>()

const emit = defineEmits<{ answer: [id: number, answer: LoLNuzlolTradeAnswer] }>()

const offering = ref(false)
const trades = computed(() => props.dto.trades ?? [])
const wait = computed(() => props.dto.tradeWait ?? 0)
const open = computed(() => (props.dto.run.status === 'active' || props.dto.run.status === 'paused') && wait.value === 0)

const STATUS: Record<LoLNuzlolTradeDto['status'], string> = {
  pending: 'En attente',
  accepted: 'Échange fait',
  refused: 'Refusé',
  cancelled: 'Annulé',
}

const name = (c: LoLNuzlolTradeChampionDto) => c.nickname || c.name
</script>

<template>
  <section class="flex flex-col gap-3">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <p class="nz-kicker m-0 text-nz-teal">Avec les autres joueurs</p>
        <h2 class="nz-title m-0 text-[26px]">Échanges</h2>
        <p class="m-0 text-[13px] text-nz-muted">
          Un champion contre un champion, de l’or en plus si besoin, avec une run de la même file. Un échange toutes les {{ dto.run.rules.tradeEvery ?? 5 }} games.
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="wait > 0" class="text-[13px] text-nz-amber">Prochain échange dans {{ wait }} game{{ wait > 1 ? 's' : '' }}</span>
        <button type="button" class="nz-btn nz-btn-sm" :disabled="busy || !open" @click="offering = true">Proposer un échange</button>
      </div>
    </header>

    <p v-if="!trades.length" class="m-0 rounded-2 border border-dashed border-nz-line-2 px-4 py-3 text-[13px] text-nz-muted">Aucune offre en cours.</p>

    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
      <li
        v-for="t in trades"
        :key="t.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2 border px-3.5 py-2.5"
        :class="t.status === 'pending' && t.incoming ? 'border-nz-teal/55 bg-nz-teal/6' : 'border-nz-line bg-nz-bg-2'"
      >
        <div class="flex min-w-[170px] flex-col gap-0.5">
          <span class="nz-label text-[12px]" :class="t.status === 'pending' ? 'text-nz-teal' : 'text-nz-muted'">
            {{ t.incoming ? 'Offre reçue' : 'Offre envoyée' }} · {{ STATUS[t.status] }}
          </span>
          <NuxtLink :to="`/nuzlol/run/${t.otherRunId}`" class="text-[14px] font-semibold text-nz-text no-underline hover:text-nz-gold">
            {{ t.otherPlayer.nickname }} <span class="font-normal text-nz-muted">· run #{{ t.otherRunNumber }}</span>
          </NuxtLink>
        </div>

        <div class="flex flex-1 items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="nz-label text-[11px] text-nz-muted">Tu donnes</span>
            <NuzlolPortrait v-if="t.gives" :champion-id="t.gives.championId" :skin-num="t.gives.skinNum" :name="name(t.gives)" :level="t.gives.level" :shiny="t.gives.shiny" size="sm" />
            <span v-else class="text-[13px] text-nz-muted">un champion parti</span>
            <span v-if="t.givesGold" class="nz-num text-[15px] text-nz-gold">+{{ t.givesGold }} or</span>
          </div>
          <Icon name="lucide:arrow-left-right" class="size-5 shrink-0 text-nz-teal" aria-hidden="true" />
          <div class="flex items-center gap-2">
            <span class="nz-label text-[11px] text-nz-muted">Tu reçois</span>
            <NuzlolPortrait v-if="t.gets" :champion-id="t.gets.championId" :skin-num="t.gets.skinNum" :name="name(t.gets)" :level="t.gets.level" :shiny="t.gets.shiny" size="sm" />
            <span v-else class="text-[13px] text-nz-muted">un champion parti</span>
            <span v-if="t.getsGold" class="nz-num text-[15px] text-nz-gold">+{{ t.getsGold }} or</span>
          </div>
        </div>

        <div v-if="t.status === 'pending'" class="flex flex-col items-end gap-1.5">
          <div class="flex gap-2">
            <template v-if="t.incoming">
              <button type="button" class="nz-btn nz-btn-sm" :disabled="busy || !!t.problem" @click="emit('answer', t.id, 'accept')">Accepter</button>
              <button type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="emit('answer', t.id, 'refuse')">Refuser</button>
            </template>
            <button v-else type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="emit('answer', t.id, 'cancel')">Annuler</button>
          </div>
          <span v-if="t.problem" class="max-w-[260px] text-right text-[12px] text-nz-amber">{{ t.problem }}</span>
        </div>
      </li>
    </ul>

    <NuzlolTradeDialog v-if="offering" :dto="dto" :busy="busy" :offer="offer" @close="offering = false" />
  </section>
</template>
