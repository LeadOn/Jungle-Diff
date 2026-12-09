<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { isAbortError } from '~/lib/types/error'
import type { LoLNuzlolLiveStatusDto } from '~/lib/types'

/**
 * The game in progress, as the run sees it: shown to the run's owner while the JungleDiff desktop app
 * reads a game on their League client. The API decides (whether the game counts, its event, the drops
 * so far, an item held outside the build); this band only asks and shows. Nothing here is stored: the
 * game itself is applied once match-v5 serves it.
 */
const desktop = useDesktopClient()
const api = useGameOnLol()

/** The API's answer moves with kills; every 15 s is enough and stays far from any rate concern. */
const POLL_MS = 15_000

const status = ref<LoLNuzlolLiveStatusDto | null>(null)
// When the last answer came, to count an item warning down between two polls.
const answeredAt = ref(0)
const now = ref(0)
let timer: ReturnType<typeof setInterval> | null = null
let clock: ReturnType<typeof setInterval> | null = null
let controller: AbortController | null = null

const ask = async () => {
  const live = desktop.live.value
  if (!live) return
  controller?.abort()
  controller = new AbortController()
  try {
    status.value = await api.getNuzlolLiveStatus(live, controller.signal)
    answeredAt.value = Date.now()
    now.value = answeredAt.value
  } catch (error) {
    if (!isAbortError(error)) console.error('[nuzlol] Statut de la game en cours indisponible:', error)
  }
}

const stop = () => {
  if (timer) clearInterval(timer)
  if (clock) clearInterval(clock)
  timer = null
  clock = null
  controller?.abort()
}

// One game at a time: a new game id resets the band, the end of the game clears it.
watch(() => desktop.live.value?.gameId ?? null, (gameId) => {
  stop()
  status.value = null
  if (!gameId) return
  void ask()
  timer = setInterval(() => { void ask() }, POLL_MS)
  clock = setInterval(() => { now.value = Date.now() }, 1000)
}, { immediate: true })

onBeforeUnmount(stop)

const drops = computed(() => status.value?.drops ?? [])

// An item outside the build: the API counts in game time, the band counts down between its answers.
const warning = computed(() => status.value?.itemWarning ?? null)
const secondsLeft = computed(() => {
  const w = warning.value
  if (!w || w.late) return 0
  return Math.max(0, Math.round(w.secondsLeft - (now.value - answeredAt.value) / 1000))
})
const countdown = computed(() => `${Math.floor(secondsLeft.value / 60)}:${String(secondsLeft.value % 60).padStart(2, '0')}`)
</script>

<template>
  <div
    v-if="desktop.live.value"
    class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2.5 text-center"
    :class="warning ? 'border-nz-red/60 bg-nz-red/12' : status && !status.counts ? 'border-nz-amber/40 bg-nz-amber/8' : 'border-nz-teal/40 bg-nz-teal/8'"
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
    <template v-if="status">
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
        <template v-if="warning.late">Gardé plus de 2 minutes : cette game ne rapportera rien.</template>
        <template v-else>Change-le dans <span class="nz-num text-[16px] text-nz-white">{{ countdown }}</span>, ou la game ne rapportera rien.</template>
      </span>
      <span v-if="drops.length" class="text-[13px] text-nz-gold">
        Drops : {{ drops.map(d => d.name).join(', ') }}<template v-if="status.dropOnDefeat"> (même en défaite)</template>
      </span>
    </template>
    <span v-else class="text-[13px] text-nz-muted">Lecture de la game…</span>
  </div>
</template>
