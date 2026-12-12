<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

/**
 * A Canopée dialog: overlay, `aria-modal`, named by the slot's heading (it receives `titleId`), focus kept inside
 * (Tab and Shift+Tab cycle) then given back, Escape and a click outside close it, the page does not scroll
 * beneath. Mount it only on the client (it teleports to `body`).
 */
const props = withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' })

const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const dialog = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null
let previousOverflow = ''

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const WIDTHS = { md: 'max-w-[520px]', lg: 'max-w-[640px]' } as const

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !dialog.value) return
  const focusable = [...dialog.value.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) {
    event.preventDefault()
    return
  }
  const active = document.activeElement
  if (event.shiftKey && (active === first || !dialog.value.contains(active))) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || !dialog.value.contains(active))) {
    event.preventDefault()
    first.focus()
  }
}

onMounted(async () => {
  previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  ;(dialog.value?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog.value)?.focus()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = previousOverflow
  previouslyFocused?.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="dialog-in fixed inset-0 z-[90] bg-overlay" aria-hidden="true" @click="emit('close')" />
    <div class="pointer-events-none fixed inset-0 z-[91] flex items-start justify-center overflow-y-auto px-3 pt-[8vh] pb-4 sm:px-4">
      <div
        ref="dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        class="dialog-in pointer-events-auto w-full overflow-hidden rounded-5 bg-surface text-ink shadow-float outline-none"
        :class="WIDTHS[props.size]"
      >
        <slot :title-id="titleId" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* Appearance only (d-3): the dialog fades in, nothing moves. Reduced motion is handled globally. */
.dialog-in {
  animation: dialog-in var(--d-3) var(--ease-out) both;
}

@keyframes dialog-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
