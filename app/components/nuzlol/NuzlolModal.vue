<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

/**
 * Frame of the NuzLoL dialogs (champion sheet, team edit): overlay, focus, Escape and scroll lock.
 * Drawn like the admin dialogs, kept apart from them since the admin space is a place apart. The
 * content receives `titleId`, which its heading carries so the dialog is named by it.
 */
const props = withDefaults(defineProps<{ size?: 'md' | 'lg' | 'xl' }>(), { size: 'lg' })

const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const dialog = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null

const WIDTHS = { md: 'max-w-[520px]', lg: 'max-w-[760px]', xl: 'max-w-[980px]' } as const

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

onMounted(async () => {
  previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  dialog.value?.querySelector<HTMLElement>('[data-autofocus], button:not([disabled])')?.focus()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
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
        class="nz-fade pointer-events-auto relative w-full overflow-hidden rounded-[8px] border border-nz-line-2 bg-nz-panel text-nz-text shadow-float"
        :class="WIDTHS[props.size]"
      >
        <button
          type="button"
          aria-label="Fermer"
          class="absolute top-3 right-3 z-10 inline-flex size-[30px] cursor-pointer items-center justify-center rounded-1 border border-nz-line-2 bg-nz-deep/80 text-nz-muted transition-colors duration-[120ms] ease-out hover:border-nz-text hover:text-nz-text"
          @click="emit('close')"
        >
          <Icon name="lucide:x" class="size-4" />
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
