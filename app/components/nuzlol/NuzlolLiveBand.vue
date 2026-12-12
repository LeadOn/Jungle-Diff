<script setup lang="ts">
import { computed } from 'vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useNuzlolLive } from '~/composables/useNuzlolLive'

/**
 * The game in progress, as the run sees it: shown to the run's owner while the JungleDiff desktop app
 * reads a game on their League client. The API decides (whether the game counts, its event, the drops
 * so far, an item held outside the build, which only warns: the game is judged on the items it ends
 * with); this band only shows what `useNuzlolLive` asked, the one poll of the window, which also feeds
 * the in-game overlays. Nothing here is stored: the game itself is applied once match-v5 serves it. While the
 * game counts, it offers the « En game » tab, where the champion played is already picked.
 */
defineProps<{
  /** The game is played with a champion of this run: the band offers its « En game » view. */
  ingame?: boolean
  /** The game is played for another of the owner's runs: its status is not this run's, so none is shown. */
  elsewhere?: boolean
}>()
const emit = defineEmits<{ view: [] }>()

const desktop = useDesktopClient()
const { status } = useNuzlolLive()

const drops = computed(() => status.value?.drops ?? [])

// An item outside the build: a warning, the game is judged on the items it ends with.
const warning = computed(() => status.value?.itemWarning ?? null)
</script>

<template>
  <div
    v-if="desktop.live.value"
    class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2.5 text-center"
    :class="elsewhere ? 'border-nz-line bg-nz-bg-2' : warning ? 'border-nz-red/60 bg-nz-red/12' : status && !status.counts ? 'border-nz-amber/40 bg-nz-amber/8' : 'border-nz-teal/40 bg-nz-teal/8'"
    role="status"
    aria-live="polite"
  >
    <span class="nz-cond flex items-center gap-2 text-[16px] tracking-[0.1em] text-nz-text uppercase">
      <span class="relative flex size-2.5" aria-hidden="true">
        <span class="absolute inset-0 animate-ping rounded-full bg-nz-red opacity-60" />
        <span class="relative size-2.5 rounded-full bg-nz-red" />
      </span>
      Game en cours
    </span>
    <span v-if="elsewhere" class="text-[13px] text-nz-muted">Elle est jouée pour une autre de tes runs.</span>
    <template v-else-if="status">
      <span v-if="status.counts" class="text-[13px] text-nz-text-2">
        {{ status.capture ? 'Game de capture : elle compte pour la roue.' : 'Elle compte pour la run.' }}
      </span>
      <span v-else class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-nz-amber">
        <Icon name="lucide:ban" class="size-4 shrink-0" aria-hidden="true" />{{ status.reason ?? 'Elle ne compte pas.' }}
      </span>
      <span v-if="status.event" class="nz-chip text-[12px]">{{ status.event.label }}<template v-if="status.event.gold"> · {{ status.event.gold }} or</template></span>
      <span v-if="warning" class="inline-flex flex-wrap items-center justify-center gap-x-2 text-[13px] text-nz-red-ink" role="alert">
        <Icon name="lucide:triangle-alert" class="size-4 shrink-0" aria-hidden="true" />
        <b>Hors build : {{ warning.names.join(', ') }}.</b>
        <span>Change-le avant la fin : le build est jugé sur tes objets de fin de game.</span>
      </span>
      <span v-if="drops.length" class="text-[13px] text-nz-gold">
        Drops : {{ drops.map(d => d.name).join(', ') }}<template v-if="status.dropOnDefeat"> (même en défaite)</template>
      </span>
      <button v-if="status.build && ingame" type="button" class="nz-btn-ghost nz-btn-sm" @click="emit('view')">
        <Icon name="lucide:swords" class="size-3.5" aria-hidden="true" />Ce que {{ status.build.name }} a le droit de prendre
      </button>
    </template>
    <span v-else class="text-[13px] text-nz-muted">Lecture de la game…</span>
  </div>
</template>
