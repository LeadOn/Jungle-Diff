<script setup lang="ts">
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { nuzlolToastTone } from '~/utils/lol-nuzlol'

/** The run's notifications: what a game, a click or a kill in progress just did. Silent on purpose. */
const store = useNuzlolStore()

// The standalone app's toasts: gold for what is gained, red for what is lost, slate otherwise.
const TONES = {
  win: 'border-nz-gold bg-nz-gold-deep',
  loss: 'border-nz-red bg-nz-red-deep',
  neutral: 'border-nz-line-2 bg-nz-panel-2',
} as const

const iconUrl = (icon: string | null) => (icon && store.meta?.version ? getChampionIconUrl(icon, store.meta.version) : '')
</script>

<template>
  <div
    aria-live="polite"
    class="pointer-events-none fixed right-3 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] z-[95] flex w-[min(360px,calc(100vw-24px))] flex-col gap-2 md:right-6 md:bottom-6"
  >
    <TransitionGroup name="nz-toast">
      <div
        v-for="toast in store.toasts"
        :key="toast.id"
        class="pointer-events-auto flex items-start gap-3 rounded-1 border px-3.5 py-3 nz-shadow"
        :class="TONES[nuzlolToastTone(toast.kind)]"
      >
        <img v-if="iconUrl(toast.icon)" :src="iconUrl(toast.icon)" alt="" class="size-10 shrink-0 rounded-1 border border-nz-white/15">
        <span v-else class="mt-1.5 size-1.5 shrink-0 rounded-full bg-nz-white" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="nz-cond m-0 text-[15px] tracking-[0.1em] text-nz-text uppercase">{{ toast.title }}</p>
          <p v-if="toast.text" class="m-0 mt-1 text-[12.5px] text-nz-text-2">{{ toast.text }}</p>
        </div>
        <button
          type="button"
          aria-label="Fermer la notification"
          class="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-1 border-0 bg-transparent text-nz-text-2 hover:bg-nz-white/10 hover:text-nz-text"
          @click="store.dismiss(toast.id)"
        >
          <Icon name="lucide:x" class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.nz-toast-enter-active,
.nz-toast-leave-active {
  transition: opacity var(--d-2, 160ms) var(--ease-out), transform var(--d-2, 160ms) var(--ease-out);
}

.nz-toast-enter-from,
.nz-toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
