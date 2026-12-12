<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useNuzlolStore } from '~/stores/nuzlol'
import type { LoLNuzlolRunState } from '~/lib/types'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * The unlock popup: a champion who just joined the run (a kill drop, live or applied by a sync, or a
 * hatched egg) gets its own card with a short chime, one at a time, instead of a plain toast. As in
 * Pokémon, this is where a drop or an egg is named: the owner gets a field, and closing the card
 * without a name ends the chance (`name` with `null`). A card with a field waits for the player.
 */
const props = defineProps<{
  run: LoLNuzlolRunState | null
  editable: boolean
}>()

const emit = defineEmits<{
  name: [uid: string, nickname: string | null]
}>()

const store = useNuzlolStore()
const voice = useNuzlolVoice()

const SHOWN_MS = 6500
let timer: ReturnType<typeof setTimeout> | null = null

const current = computed(() => store.unlocks[0] ?? null)
const shiny = computed(() => !!current.value?.title.includes('SHINY'))
const title = computed(() => current.value?.title.replace(/^✦ SHINY ! /, '') ?? '')
const championName = computed(() => {
  const icon = current.value?.icon
  return (icon && store.meta?.champions.find(c => c.id === icon)?.name) || icon || ''
})
const waiting = computed(() => Math.max(0, store.unlocks.length - 1))

const nickname = ref('')
const naming = computed(() => {
  const uid = current.value?.uid
  return !!uid && props.editable && !!props.run?.champions.some(c => c.uid === uid && c.renameOpen)
})

// A card asking for a nickname takes the focus (its field, as it appears: the cards trade places through a transition),
// and gives it back where it was once the queue is done.
const card = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null
// A function ref runs again on every render of the field: focus each field once only.
const focused = new WeakSet<HTMLInputElement>()
const focusName = (el: unknown) => {
  if (!(el instanceof HTMLInputElement) || focused.has(el)) return
  focused.add(el)
  if (!card.value?.contains(document.activeElement)) {
    returnFocus ??= document.activeElement instanceof HTMLElement ? document.activeElement : null
  }
  el.focus()
}

const close = () => {
  const entry = current.value
  if (!entry) return
  if (naming.value && entry.uid) emit('name', entry.uid, nickname.value.trim() || null)
  const hadFocus = !!card.value?.contains(document.activeElement)
  store.dismissUnlock(entry.id)
  // The next card in the queue asks again; otherwise the focus goes back.
  if (hadFocus && !current.value) {
    returnFocus?.focus()
    returnFocus = null
  }
}

watch(() => current.value?.id, (id) => {
  if (timer) clearTimeout(timer)
  timer = null
  nickname.value = ''
  if (id == null) return
  voice.chime()
  if (!naming.value) timer = setTimeout(close, SHOWN_MS)
}, { immediate: true })

// The run prop may update after the queue does: a card that turns out to be nameable stops its timer.
watch(naming, (value) => {
  if (value && timer) {
    clearTimeout(timer)
    timer = null
  }
})

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 top-[76px] z-[96] flex justify-center px-3" role="status" aria-live="polite">
    <Transition name="nz-unlock" mode="out-in">
      <div
        v-if="current"
        ref="card"
        :key="current.id"
        class="pointer-events-auto relative flex w-[min(330px,100%)] flex-col items-center gap-1.5 rounded-[8px] border bg-nz-panel px-[18px] pt-4 pb-[18px] text-center nz-shadow-lg"
        :class="shiny ? 'nz-shiny-frame' : 'border-nz-gold nz-glow-gold'"
        @keydown.esc="close"
      >
        <span class="nz-kicker inline-flex items-center gap-1.5" :class="shiny ? 'text-nz-shiny' : 'text-nz-gold'">
          <Icon :name="shiny ? 'lucide:sparkles' : 'lucide:lock-open'" class="size-3.5" aria-hidden="true" />
          {{ shiny ? 'Shiny débloqué' : 'Débloqué' }}
        </span>
        <NuzlolPortrait
          v-if="current.icon"
          :champion-id="current.icon"
          :name="championName"
          :shiny="shiny"
          size="lg"
          class="my-1"
        />
        <p class="nz-cond m-0 text-[24px] tracking-[0.03em] text-nz-text">{{ title }}</p>
        <p v-if="current.text" class="m-0 text-[13px] text-nz-muted">{{ current.text }}</p>
        <form v-if="naming" class="mt-1 flex w-full gap-1.5" @submit.prevent="close">
          <label class="sr-only" :for="`nz-unlock-name-${current.id}`">Surnom</label>
          <input
            :id="`nz-unlock-name-${current.id}`"
            :ref="focusName"
            v-model="nickname"
            maxlength="24"
            autocomplete="off"
            placeholder="Petit nom… maintenant ou jamais"
            class="nz-input h-9 flex-1 text-[13.5px]"
          >
          <button type="submit" class="nz-btn nz-btn-sm">{{ nickname.trim() ? 'Nommer' : 'Sans surnom' }}</button>
        </form>
        <p v-if="waiting" class="nz-label m-0 text-nz-muted">+{{ waiting }} à suivre</p>
        <button
          type="button"
          aria-label="Fermer"
          class="absolute top-2 right-2 inline-flex size-[30px] cursor-pointer items-center justify-center rounded-1 border border-nz-line-2 bg-transparent text-nz-muted hover:border-nz-text hover:text-nz-text"
          @click="close"
        >
          <Icon name="lucide:x" class="size-4" aria-hidden="true" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.nz-unlock-enter-active,
.nz-unlock-leave-active {
  transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out);
}

.nz-unlock-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.97);
}

.nz-unlock-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
