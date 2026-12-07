<script setup lang="ts">
import { computed } from 'vue'
import { formatClock, formatDayMonth } from '~/utils/date'
import { nuzlolPlainText, nuzlolShortName, nuzlolTeam } from '~/utils/lol-nuzlol'
import type { LoLNuzlolLiveStatusDto, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolMountain from './NuzlolMountain.vue'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * The run at a glance: the mountain, what the next game is worth, the team, the game in progress
 * when the local bridge reads one, and the last lines of the journal.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  live: LoLNuzlolLiveStatusDto | null
}>()

const emit = defineEmits<{
  open: [uid: string]
  tab: [tab: string]
}>()

const run = computed(() => props.dto.run)
const summary = computed(() => props.dto.summary)
const team = computed(() => nuzlolTeam(run.value))
const placement = computed(() => run.value.validGames < run.value.rules.placementGames)
const pendingWheels = computed(() => run.value.wheels.filter(w => w.status === 'ready' || w.status === 'spun').length)
const roundProgress = computed(() => Math.max(0, Math.min(100, (run.value.rounds.progress / Math.max(1, run.value.rules.roundEveryLP)) * 100)))
const liveDrops = computed(() => (props.live?.drops ?? []).map(d => d.name).join(', '))
const nextEvent = computed(() => (run.value.rounds.pending > 0 ? null : run.value.nextEvent))
const capricious = computed(() => team.value.filter(c => props.dto.championStatus[c.uid]?.resting && c.whim))
const recent = computed(() => [...run.value.journal].reverse().slice(0, 8))

const kpis = computed(() => [
  { label: 'Games survécues', value: String(summary.value.survived) },
  { label: 'Bilan', value: `${summary.value.wins} V · ${summary.value.losses} D` },
  { label: 'Elo moyen', value: summary.value.avgElo || '—' },
  { label: 'Pic', value: summary.value.peakElo || '—' },
  { label: 'Champions', value: `${summary.value.alive} en vie · ${summary.value.fallen} tombés` },
  { label: 'Meilleure série', value: String(summary.value.bestStreak) },
])
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
    <div class="flex min-w-0 flex-col gap-5">
      <section
        v-if="live"
        aria-live="polite"
        class="flex flex-wrap items-center gap-3.5 px-4 py-3"
        :class="live.counts ? 'nz-panel-red' : 'nz-panel'"
      >
        <span class="nz-ping nz-ping-red" aria-hidden="true" />
        <b class="nz-cond text-[15px] tracking-[0.08em] uppercase">En partie</b>
        <span class="min-w-0 flex-1 text-[13.5px] text-nz-text-2">
          <template v-if="!live.counts">Cette game ne compte pas pour la run{{ live.reason ? ` : ${nuzlolPlainText(live.reason)}` : '' }}.</template>
          <template v-else>
            Game {{ live.capture ? 'de capture' : 'de la run' }} en cours.
            <template v-if="live.event && live.event.kind !== 'capture'"> {{ live.event.label }}{{ live.event.gold ? ` (+${live.event.gold} or)` : '' }}.</template>
            <template v-if="live.whim"> Caprice : build {{ live.whim }} imposé.</template>
            <template v-if="liveDrops"> Drops : {{ liveDrops }}.</template>
          </template>
        </span>
      </section>

      <button
        v-if="pendingWheels"
        type="button"
        class="nz-panel-gold flex w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left"
        @click="emit('tab', 'wheel')"
      >
        <span class="nz-ping" aria-hidden="true" />
        <b class="nz-cond text-[15px] tracking-[0.08em] uppercase">Capture</b>
        <span class="flex-1 text-[13.5px] text-nz-text-2">{{ pendingWheels }} roue{{ pendingWheels > 1 ? 's' : '' }} à tourner.</span>
        <em class="nz-label text-[13px] text-nz-gold not-italic">Tourner la roue →</em>
      </button>

      <dl class="m-0 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div v-for="k in kpis" :key="k.label" class="flex flex-col gap-1.5 rounded-2 border border-nz-line bg-nz-bg-2 px-3.5 py-3">
          <dt class="nz-label text-nz-muted">{{ k.label }}</dt>
          <dd class="nz-num m-0 text-[24px] text-nz-text">{{ k.value }}</dd>
        </div>
      </dl>

      <section class="nz-panel flex flex-col gap-3 px-[18px] py-4" :class="nextEvent?.kind === 'doubleXp' ? '!border-nz-gold/55' : ''">
        <h2 class="nz-label m-0 text-[13px] text-nz-muted">Prochaine game</h2>
        <template v-if="run.rounds.pending > 0">
          <p class="nz-cond m-0 text-[24px] text-nz-gold">Game de capture</p>
          <p class="m-0 text-[13.5px] text-nz-text-2">
            Gagne-la et une roue s’ouvre{{ run.rules.captureLoss === 'retry' ? ' ; perdue, la suivante rejoue la capture.' : ' ; perdue, la capture est perdue.' }}
            <span v-if="run.rounds.pending > 1" class="text-nz-muted"> ({{ run.rounds.pending }} rounds en attente)</span>
          </p>
        </template>
        <p v-else-if="placement" class="m-0 text-[13.5px] text-nz-text-2">
          Placement : <b class="nz-num text-[16px] text-nz-text">{{ run.validGames }}/{{ run.rules.placementGames }}</b> games. Un round s’ouvre toutes les {{ run.rules.roundEveryWins }} victoire{{ run.rules.roundEveryWins > 1 ? 's' : '' }}.
        </p>
        <div v-else class="flex flex-col gap-2.5">
          <p class="m-0 flex items-baseline gap-2.5">
            <b class="nz-num text-[48px] text-nz-text">{{ Math.max(0, run.rules.roundEveryLP - run.rounds.progress) }}</b>
            <span class="nz-label text-[14px] text-nz-text-2">LP avant le prochain round</span>
          </p>
          <span class="relative block h-[26px] overflow-hidden rounded-1 border border-nz-line-2 bg-nz-bg-2">
            <span class="absolute inset-y-0 left-0 bg-gradient-to-r from-nz-gold/35 to-nz-gold/70 transition-[width] duration-200 ease-out" :style="{ width: `${roundProgress}%` }" />
            <span class="nz-label relative grid h-full place-items-center text-[12px] text-nz-text">{{ run.rounds.progress }} / {{ run.rules.roundEveryLP }} LP</span>
          </span>
        </div>
        <div
          v-if="nextEvent"
          class="flex flex-wrap items-center gap-2.5 rounded-1 border px-3 py-2.5"
          :class="nextEvent.kind === 'doubleXp' ? 'border-nz-gold/55 bg-nz-gold/8' : 'border-nz-line-2 bg-nz-bg-2'"
        >
          <Icon :name="nextEvent.kind === 'doubleXp' ? 'lucide:chevrons-up' : 'lucide:target'" class="size-4 shrink-0 text-nz-gold" aria-hidden="true" />
          <span class="min-w-0 flex-1 text-[13.5px] text-nz-text-2">
            <b class="nz-cond text-[16px] tracking-[0.04em] uppercase" :class="nextEvent.kind === 'doubleXp' ? 'text-nz-gold-2' : 'text-nz-text'">{{ nextEvent.kind === 'doubleXp' ? 'Double XP' : 'Objectif' }}</b>
            · {{ nextEvent.kind === 'doubleXp' ? 'Une victoire vaut deux niveaux (trois avec le MVP).' : nextEvent.label }}
          </span>
          <span v-if="nextEvent.gold" class="nz-num inline-flex items-center gap-1.5 text-[17px] text-nz-gold-2"><span class="nz-coin" aria-hidden="true" />+{{ nextEvent.gold }}</span>
        </div>
        <p class="m-0 text-[12.5px] text-nz-muted">MVP de la game : un niveau de plus, et +{{ run.rules.mvpGold }} or.</p>
        <p v-for="c in capricious" :key="c.uid" class="m-0 flex items-start gap-2 rounded-1 border border-nz-amber/40 bg-nz-amber/7 px-3 py-2 text-[13px] text-nz-amber">
          <span><b class="font-[700]">{{ nuzlolShortName(c) }}</b> fait un caprice : s’il rejoue tout de suite, build {{ c.whim }} imposé. Joue quelqu’un d’autre pour le calmer.</span>
        </p>
      </section>

      <section class="flex flex-col gap-3">
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="nz-label m-0 text-[13px] text-nz-muted">Équipe</h2>
          <button type="button" class="nz-link nz-label cursor-pointer border-0 bg-transparent p-0 text-[12.5px]" @click="emit('tab', 'team')">Gérer</button>
        </div>
        <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
          <li v-for="c in team" :key="c.uid" class="w-[104px]">
            <button type="button" class="block w-full cursor-pointer border-0 bg-transparent p-0" @click="emit('open', c.uid)">
              <NuzlolPortrait :champion-id="c.championId" :skin-num="c.skinNum" :name="nuzlolShortName(c)" :shiny="c.shiny" :level="c.level" size="sm" fluid />
            </button>
          </li>
        </ul>
      </section>

      <section class="nz-panel flex flex-col gap-3 px-[18px] py-4">
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="nz-label m-0 text-[13px] text-nz-muted">Derniers événements</h2>
          <button type="button" class="nz-link nz-label cursor-pointer border-0 bg-transparent p-0 text-[12.5px]" @click="emit('tab', 'journal')">Tout le journal</button>
        </div>
        <ol class="m-0 flex list-none flex-col gap-2.5 p-0">
          <li v-for="entry in recent" :key="entry.id" class="flex items-start gap-2.5">
            <span class="mt-[5px] size-2 shrink-0 rounded-full bg-nz-gold" aria-hidden="true" />
            <span class="flex min-w-0 flex-col">
              <span class="text-[13.5px] font-semibold text-nz-text">{{ nuzlolPlainText(entry.text) }}</span>
              <small class="nz-label text-[10.5px] text-nz-muted">{{ formatDayMonth(entry.on) }} · {{ formatClock(entry.on) }}</small>
            </span>
          </li>
        </ol>
      </section>
    </div>

    <aside class="nz-panel px-[18px] py-4 lg:sticky lg:top-24 lg:self-start">
      <h2 class="nz-label m-0 mb-3 text-[13px] text-nz-muted">La montagne</h2>
      <NuzlolMountain :rank="run.rank" :peak-abs="run.peakAbs" :start-abs="run.startAbs" :normal="run.mode === 'normal'" />
    </aside>
  </div>
</template>
