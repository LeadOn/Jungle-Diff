<script setup lang="ts">
import { computed } from 'vue'
import { nuzlolChampion } from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolWheel from './NuzlolWheel.vue'

/**
 * The « Roue » tab: the capture wheels to spin or confirm, then the captures already made. The draw is the API's;
 * the wheel only shows it.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  /** The run is being played (active or paused): only then can its owner spin. */
  live: boolean
  busy: boolean
}>()

const emit = defineEmits<{ act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest] }>()

const run = computed(() => props.dto.run)
const ownedKeys = computed(() => run.value.champions.map(c => c.key))
const rerolls = computed(() => run.value.inventory.reroll ?? 0)
const openWheels = computed(() => run.value.wheels.filter(w => w.status === 'ready' || w.status === 'spun'))
const closedWheels = computed(() => run.value.wheels.filter(w => w.status === 'done' || w.status === 'released').reverse())
const championName = (uid: string | null) => (uid ? nuzlolChampion(run.value, uid)?.name ?? '' : '')
</script>

<template>
  <div class="flex flex-col gap-5">
    <div v-if="!openWheels.length" class="flex flex-col items-center gap-2 rounded-2 border border-dashed border-nz-line-2 px-6 py-12 text-center">
      <h2 class="nz-title m-0 text-[30px]">Aucune roue à tourner</h2>
      <p class="m-0 max-w-[56ch] text-nz-muted">Gagne une game de capture pour en ouvrir une. Les drops arrivent, eux, directement dans la run.</p>
    </div>
    <NuzlolWheel
      v-for="wheel in openWheels"
      :key="wheel.id"
      :wheel="wheel"
      :owned-keys="ownedKeys"
      :skins="dto.ownedSkins ?? {}"
      :league-owned="dto.ownedChampions"
      :owner="dto.canEdit ? null : dto.player.nickname"
      :can-edit="dto.canEdit && live"
      :rerolls="rerolls"
      :busy="busy"
      @spin="(reroll) => emit('act', 'wheel-spin', { wheelId: wheel.id, reroll })"
      @confirm="(nickname) => emit('act', 'wheel-confirm', { wheelId: wheel.id, nickname })"
    />
    <section v-if="closedWheels.length" class="nz-panel flex flex-col gap-1 px-4 py-3.5">
      <h2 class="nz-label m-0 mb-2 text-[13px] text-nz-muted">Captures passées</h2>
      <ul class="m-0 flex list-none flex-col p-0">
        <li v-for="wheel in closedWheels" :key="wheel.id" class="flex items-center justify-between gap-3 border-b border-nz-line py-2 text-[13.5px] last:border-b-0">
          <span class="flex items-center gap-2.5">
            <span class="size-2 rounded-full" :class="wheel.status === 'done' ? 'bg-nz-gold' : 'bg-nz-faint'" aria-hidden="true" />
            <span class="nz-cond text-[15px] tracking-[0.04em]">Game {{ wheel.gameNo }}</span>
            <span :class="wheel.status === 'done' ? 'text-nz-text' : 'text-nz-muted'">{{ wheel.status === 'done' ? championName(wheel.resultUid) || 'capturé' : 'relâché' }}</span>
          </span>
          <span class="nz-label text-nz-muted">{{ wheel.rerolls ? `${wheel.rerolls} relance${wheel.rerolls > 1 ? 's' : ''}` : '' }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
