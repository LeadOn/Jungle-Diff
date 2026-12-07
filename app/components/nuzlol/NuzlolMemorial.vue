<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { nuzlolAbsLp, nuzlolLoadingArt, nuzlolShortName } from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolChampionRef, LoLNuzlolRunDto } from '~/lib/types'

/**
 * The run's memorial, as the standalone NuzLoL draws it: the run's toll in a band, the last fallen
 * champion on a large headstone, every other one on a small stone beside it. A stone picks the large
 * one. A revive from the bag brings a dead champion back from here.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  busy?: boolean
}>()

const emit = defineEmits<{
  open: [uid: string]
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const store = useNuzlolStore()
const run = computed(() => props.dto.run)
const version = computed(() => store.meta?.version ?? '')

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0)
const fallen = computed(() => run.value.champions
  .filter(c => c.status !== 'alive')
  .slice()
  .sort((a, b) => time(b.diedOn) - time(a.diedOn)))
const valid = computed(() => run.value.games.filter(g => g.valid))
const deaths = computed(() => fallen.value.filter(c => c.status === 'dead').length)

/** LP over the run: from the rank before its first ranked game to now, else the sum of the known deltas. */
const lpNet = computed(() => {
  const first = run.value.games.find(g => g.absAfter != null)
  const now = nuzlolAbsLp(run.value.rank)
  if (first?.absAfter != null && now != null) return now - (first.absAfter - (first.lpDelta ?? 0))
  return valid.value.reduce((sum, g) => sum + (g.lpDelta ?? 0), 0)
})

/** The enemy champion that sent the most of the run's champions to the memorial. */
const nemesis = computed(() => {
  const count = new Map<string, { ref: LoLNuzlolChampionRef, n: number }>()
  for (const c of fallen.value) {
    if (!c.deathAgainst) continue
    const entry = count.get(c.deathAgainst.key) ?? { ref: c.deathAgainst, n: 0 }
    entry.n++
    count.set(c.deathAgainst.key, entry)
  }
  return [...count.values()].sort((a, b) => b.n - a.n)[0] ?? null
})

const picked = ref<string | null>(null)
const selected = computed(() => fallen.value.find(c => c.uid === picked.value) ?? fallen.value[0] ?? null)
const isLast = computed(() => !!selected.value && selected.value.uid === fallen.value[0]?.uid)

const iconOf = (ref: LoLNuzlolChampionRef) => {
  const id = ref.id ?? store.meta?.champions.find(c => c.key === ref.key)?.id
  return id && version.value ? getChampionIconUrl(id, version.value) : ''
}

const EPITAPHS = [
  (k: string) => `s’est fait gap par ${k}`,
  (k: string) => `n’a pas survécu à ${k}`,
  (k: string) => `est tombé face à ${k}`,
  (k: string) => `a croisé ${k} une fois de trop`,
]
/** One line per stone, picked from the uid so it never changes between two readings. */
const epitaph = (c: LoLNuzlolChampion) => {
  if (c.status === 'gone') return 'est parti, lassé d’attendre son tour'
  const killer = c.deathAgainst?.name
  if (!killer) return 'est tombé au combat'
  const i = [...c.uid].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % EPITAPHS.length
  return EPITAPHS[i]?.(killer) ?? 'est tombé au combat'
}

/** Day of the run (1 = the day it started) on which the champion fell. */
const dayOf = (c: LoLNuzlolChampion) => {
  const start = time(run.value.startedOn)
  const end = time(c.diedOn)
  return start && end ? Math.floor((end - start) / 86400000) + 1 : null
}

const kicker = computed(() => {
  const c = selected.value
  if (!c) return ''
  if (isLast.value) return c.status === 'gone' ? 'Dernier départ' : 'Dernier tombé'
  return c.status === 'gone' ? 'Parti' : 'Tombé'
})
const where = computed(() => {
  const c = selected.value
  if (!c) return ''
  const day = dayOf(c)
  return [`Run #${run.value.number}`, day ? `Jour ${day}` : null, c.deathGame ? `Game ${c.deathGame}` : null].filter(Boolean).join(' · ')
})

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const revives = computed(() => run.value.inventory.revive ?? 0)
const canRevive = computed(() => props.dto.canEdit
  && (run.value.status === 'active' || run.value.status === 'paused')
  && revives.value > 0
  && selected.value?.status === 'dead')

const onArtError = (event: Event, c: LoLNuzlolChampion) => {
  const img = event.target as HTMLImageElement
  const base = nuzlolLoadingArt(c.championId, 0)
  if (img.src !== base) img.src = base
  else img.classList.add('invisible')
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <dl class="m-0 flex flex-wrap border-y border-nz-line">
      <div class="mr-6 flex flex-col gap-1 border-r border-nz-line py-3 pr-6">
        <dt class="nz-label text-[10.5px] tracking-[0.14em] text-nz-muted">Tombés</dt>
        <dd class="nz-num m-0 text-[30px] text-nz-red-ink">{{ fallen.length }}</dd>
      </div>
      <div class="mr-6 flex flex-col gap-1 border-r border-nz-line py-3 pr-6">
        <dt class="nz-label text-[10.5px] tracking-[0.14em] text-nz-muted">Games jouées</dt>
        <dd class="nz-num m-0 text-[30px] text-nz-text">{{ valid.length }}</dd>
      </div>
      <div class="mr-6 flex flex-col gap-1 border-r border-nz-line py-3 pr-6">
        <dt class="nz-label text-[10.5px] tracking-[0.14em] text-nz-muted">LP gagnés</dt>
        <dd class="nz-num m-0 text-[30px]" :class="lpNet >= 0 ? 'text-nz-green' : 'text-nz-red-ink'">{{ signed(lpNet) }}</dd>
      </div>
      <div class="mr-6 flex flex-col gap-1 border-r border-nz-line py-3 pr-6">
        <dt class="nz-label text-[10.5px] tracking-[0.14em] text-nz-muted">Games / mort</dt>
        <dd class="nz-num m-0 text-[30px] text-nz-text">{{ deaths ? (valid.length / deaths).toFixed(1).replace('.', ',') : '—' }}</dd>
      </div>
      <div class="flex flex-col gap-1 py-3">
        <dt class="nz-label text-[10.5px] tracking-[0.14em] text-nz-muted">Bourreau</dt>
        <dd class="nz-cond m-0 flex items-center gap-2 text-[24px] text-nz-text">
          <template v-if="nemesis">
            <img v-if="iconOf(nemesis.ref)" :src="iconOf(nemesis.ref)" :alt="nemesis.ref.name" class="size-7 rounded-full border border-nz-line-2">
            {{ nemesis.ref.name }}
            <span class="text-[15px] text-nz-red-ink">×{{ nemesis.n }}</span>
          </template>
          <template v-else>—</template>
        </dd>
      </div>
    </dl>

    <div v-if="!selected" class="flex flex-col items-center gap-2 rounded-2 border border-dashed border-nz-line-2 px-6 py-12 text-center">
      <h2 class="nz-title m-0 text-[30px]">Personne n’est tombé.</h2>
      <p class="m-0 text-nz-muted">Pour l’instant. Une défaite suffit à remplir cette page.</p>
    </div>

    <div v-else class="grid gap-9 md:grid-cols-[clamp(300px,30vw,420px)_1fr] md:items-start">
      <div class="flex flex-col">
        <!-- The headstone: an arch of grey art over a stone plate, on a base. -->
        <div
          class="relative h-[clamp(480px,64vh,700px)] overflow-hidden rounded-t-[230px] rounded-b-2 border-[6px] border-nz-stone bg-nz-stone-deep nz-stone-frame"
          data-photo
        >
          <img
            :key="`${selected.uid}-${selected.skinNum}`"
            :src="nuzlolLoadingArt(selected.championId, selected.skinNum)"
            :alt="selected.name"
            class="absolute inset-0 size-full object-cover object-[50%_12%] contrast-105 grayscale brightness-[0.85]"
            @error="onArtError($event, selected)"
          >
          <div class="absolute inset-x-3 bottom-3 flex flex-col gap-1 rounded-1 border border-nz-stone bg-nz-deep/93 px-3.5 py-3 text-nz-text">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="nz-label text-[10px] text-nz-red">{{ kicker }}</span>
              <span class="nz-label text-[10px] text-nz-muted">{{ where }}</span>
            </div>
            <strong class="nz-cond text-[32px] uppercase">{{ selected.name }}</strong>
            <span class="nz-label text-nz-muted">{{ selected.nickname ? `${selected.nickname} · ` : '' }}Niv. {{ selected.level }}</span>
            <em class="text-[12.5px] text-nz-text-2">{{ epitaph(selected) }}{{ selected.deathKda ? ` — ${selected.deathKda}` : '' }}</em>
            <div class="mt-2 flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-nz-stone/70 pt-2">
              <div class="flex flex-col">
                <span class="nz-label text-[9.5px] text-nz-muted">Games</span>
                <b class="nz-num text-[18px]">{{ selected.stats.games }}</b>
              </div>
              <div class="flex flex-col">
                <span class="nz-label text-[9.5px] text-nz-muted">LP gagnés</span>
                <b class="nz-num text-[18px]" :class="selected.stats.lp >= 0 ? 'text-nz-green' : 'text-nz-red-ink'">{{ signed(selected.stats.lp) }}</b>
              </div>
              <div class="flex flex-col">
                <span class="nz-label text-[9.5px] text-nz-muted">KDA final</span>
                <b class="nz-num text-[18px]">{{ selected.deathKda ? selected.deathKda.replaceAll('/', ' / ') : '—' }}</b>
              </div>
              <div v-if="selected.deathAgainst" class="ml-auto flex items-center gap-2">
                <img v-if="iconOf(selected.deathAgainst)" :src="iconOf(selected.deathAgainst)" :alt="selected.deathAgainst.name" class="size-8 rounded-full border border-nz-red/60">
                <span class="flex flex-col">
                  <span class="nz-label text-[9.5px] text-nz-muted">Tué par</span>
                  <b class="nz-cond text-[15px]">{{ selected.deathAgainst.name }}</b>
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="-mx-2.5 h-4 rounded-[3px] bg-gradient-to-b from-nz-stone to-nz-stone-deep nz-shadow" aria-hidden="true" />
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="nz-btn-ghost nz-btn-sm" @click="emit('open', selected.uid)">Voir sa fiche</button>
          <button
            v-if="canRevive"
            type="button"
            class="nz-btn nz-btn-sm"
            :disabled="busy"
            :aria-busy="busy || undefined"
            @click="emit('act', 'use', { item: 'revive', target: selected.uid })"
          >
            Ramener · Rappel ({{ revives }})
          </button>
        </div>
      </div>

      <section class="flex flex-col gap-3.5">
        <h2 class="m-0 flex items-baseline gap-2 border-b border-nz-line pb-2.5">
          <span class="nz-cond text-[19px] tracking-[0.04em]">{{ fallen.length }} champion{{ fallen.length > 1 ? 's' : '' }} tombé{{ fallen.length > 1 ? 's' : '' }}</span>
          <span class="text-[13px] text-nz-muted">en {{ valid.length }} games</span>
        </h2>
        <ul class="m-0 flex list-none flex-wrap gap-3.5 p-0">
          <li v-for="c in fallen" :key="c.uid">
            <button
              type="button"
              class="relative block aspect-[2/3] w-[clamp(96px,7.5vw,140px)] cursor-pointer overflow-hidden rounded-t-[70px] rounded-b-1 border-[3px] bg-nz-stone-deep p-0 text-center transition-[border-color,box-shadow] duration-150 ease-out"
              :class="[
                c.uid === selected.uid ? 'border-nz-red shadow-[0_0_18px_color-mix(in_oklch,var(--nz-red)_35%,transparent)]' : 'border-nz-stone hover:border-nz-muted',
                c.status === 'gone' ? 'border-dashed' : '',
              ]"
              :aria-pressed="c.uid === selected.uid"
              :title="`${nuzlolShortName(c)} · ${epitaph(c)}`"
              data-photo
              @click="picked = c.uid"
            >
              <img
                :src="nuzlolLoadingArt(c.championId, c.skinNum)"
                :alt="c.name"
                loading="lazy"
                class="absolute inset-0 size-full object-cover object-[50%_12%] grayscale brightness-80"
                @error="onArtError($event, c)"
              >
              <span class="absolute inset-x-[3px] bottom-[3px] flex flex-col gap-0.5 rounded-[2px] bg-nz-deep/90 px-0.5 py-1 text-nz-text">
                <b class="nz-cond truncate text-[12px] uppercase">{{ c.name }}</b>
                <small class="truncate text-[9.5px] text-nz-muted">Niv. {{ c.level }} · {{ c.status === 'gone' ? 'parti' : c.deathAgainst?.name ?? 'défaite' }}</small>
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
