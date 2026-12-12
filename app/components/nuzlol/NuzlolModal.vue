<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { openNuzlolModals as open } from '~/utils/lol-nuzlol'

/**
 * Frame of the NuzLoL dialogs (champion sheet, team edit): overlay, focus kept inside (Tab and Shift+Tab cycle),
 * Escape and scroll lock. Only the dialog on top answers the keys, so a dialog opened from another one closes alone.
 * Drawn like the admin dialogs, kept apart from them since the admin space is a place apart. The
 * content receives `titleId`, which its heading carries so the dialog is named by it.
 */
const props = withDefaults(defineProps<{ size?: 'md' | 'lg' | 'xl' }>(), { size: 'lg' })

const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const dialog = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null
let previousOverflow = ''

const me = Symbol('nuzlol-modal')

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const WIDTHS = { md: 'max-w-[520px]', lg: 'max-w-[760px]', xl: 'max-w-[980px]' } as const

const onKeydown = (event: KeyboardEvent) => {
  if (open[open.length - 1] !== me) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !dialog.value) return
  const focusable = [...dialog.value.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return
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
  open.push(me)
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  ;(dialog.value?.querySelector<HTMLElement>('[data-autofocus], button:not([disabled])') ?? dialog.value)?.focus()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  open.splice(open.indexOf(me), 1)
  document.body.style.overflow = previousOverflow
  previouslyFocused?.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="nz-skin nz-fade fixed inset-0 z-[90] bg-overlay backdrop-blur-sm" @click="emit('close')" />
    <div class="nz-skin pointer-events-none fixed inset-0 z-[91] flex bg-transparent items-start justify-center overflow-y-auto px-3 pt-[5vh] pb-6">
      <div
        ref="dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        class="nz-fade pointer-events-auto relative w-full overflow-hidden rounded-[8px] border border-nz-line-2 bg-nz-panel text-nz-text shadow-float"
        :class="WIDTHS[props.size]"
      >
        <button
          type="button"
          aria-label="Fermer"
          class="absolute top-3 right-3 z-10 inline-flex size-[30px] cursor-pointer items-center justify-center rounded-1 border border-nz-line-2 bg-nz-deep/80 text-nz-muted transition-colors duration-[120ms] ease-out hover:border-nz-text hover:text-nz-text"
          @click="emit('close')"
        >
          <Icon name="lucide:x" class="size-4" aria-hidden="true" />
        </button>
        <slot :title-id="titleId" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.nz-fade {
  animation: nz-fade var(--d-3) var(--ease-out) both;
}

@keyframes nz-fade {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
</style>
